import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth/guards';
import {
  jsonError,
  limitOrNull,
  logServerError,
  readJsonObject,
} from '@/lib/api';
import { clientFacingError } from '@/lib/http';
import { serializeCourse } from '@/lib/serializers';
import { deleteFile } from '@/lib/storage';
import {
  LIMITS,
  cleanText,
  isUuid,
  isValidSemester,
  isValidYear,
} from '@/lib/validation';

const WRITE_LIMIT = 30;
const WRITE_WINDOW_MS = 60_000;
const INVALID_DATA = 'Dados inválidos. Confirma o nome, o ano e o semestre.';

interface Params {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    const guard = await requireAdmin();
    if (guard.response) return guard.response;

    const limited = limitOrNull(
      `courses:${guard.user.id}`,
      WRITE_LIMIT,
      WRITE_WINDOW_MS
    );
    if (limited) return limited;

    const { id } = await params;
    if (!isUuid(id))
      return jsonError('Unidade curricular não encontrada.', 404);

    const body = await readJsonObject(request);
    if (!body) return jsonError(INVALID_DATA, 400);

    const data: Prisma.CourseUpdateInput = {};

    if (body.name !== undefined) {
      const name = cleanText(body.name, LIMITS.courseName);
      if (!name) return jsonError(INVALID_DATA, 400);
      data.name = name;
    }
    if (body.year !== undefined) {
      if (!isValidYear(body.year)) return jsonError(INVALID_DATA, 400);
      data.year = body.year;
    }
    if (body.semester !== undefined) {
      if (!isValidSemester(body.semester)) return jsonError(INVALID_DATA, 400);
      data.semester = body.semester;
    }

    const updated = await prisma.course.update({
      where: { id },
      data,
      include: { _count: { select: { materials: true } } },
    });

    return NextResponse.json(
      serializeCourse(updated, updated._count.materials)
    );
  } catch (error) {
    logServerError('courses/[id]', error);
    return jsonError(
      clientFacingError(error, 'Erro ao atualizar a unidade curricular.'),
      500
    );
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const guard = await requireAdmin();
    if (guard.response) return guard.response;

    const limited = limitOrNull(
      `courses:${guard.user.id}`,
      WRITE_LIMIT,
      WRITE_WINDOW_MS
    );
    if (limited) return limited;

    const { id } = await params;
    if (!isUuid(id))
      return jsonError('Unidade curricular não encontrada.', 404);

    const materials = await prisma.material.findMany({
      where: { courseId: id },
      select: { storagePath: true },
    });

    // Remove the rows first: if that fails, no file has been lost yet.
    await prisma.course.delete({ where: { id } });

    await Promise.all(
      materials
        .map((m) => m.storagePath)
        .filter((p): p is string => Boolean(p))
        .map((p) => deleteFile(p))
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    logServerError('courses/[id]', error);
    return jsonError(
      clientFacingError(error, 'Erro ao eliminar a unidade curricular.'),
      500
    );
  }
}
