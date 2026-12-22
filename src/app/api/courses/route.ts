import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { requireAdmin, requireUser } from '@/lib/auth/guards';
import {
  jsonError,
  limitOrNull,
  logServerError,
  readJsonObject,
} from '@/lib/api';
import { clientFacingError } from '@/lib/http';
import { serializeCourse } from '@/lib/serializers';
import {
  LIMITS,
  cleanText,
  isValidSemester,
  isValidYear,
} from '@/lib/validation';

const WRITE_LIMIT = 30;
const WRITE_WINDOW_MS = 60_000;

export async function GET() {
  try {
    const guard = await requireUser();
    if (guard.response) return guard.response;

    const isAdmin = guard.user.role === 'ADMIN';
    const courses = await prisma.course.findMany({
      include: {
        _count: {
          select: {
            materials: isAdmin ? true : { where: { reviewStatus: 'approved' } },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return NextResponse.json(
      courses.map((course) => serializeCourse(course, course._count.materials))
    );
  } catch (error) {
    logServerError('courses', error);
    return jsonError(
      clientFacingError(error, 'Erro ao carregar as unidades curriculares.'),
      500
    );
  }
}

export async function POST(request: Request) {
  try {
    const guard = await requireAdmin();
    if (guard.response) return guard.response;

    const limited = limitOrNull(
      `courses:${guard.user.id}`,
      WRITE_LIMIT,
      WRITE_WINDOW_MS
    );
    if (limited) return limited;

    const body = await readJsonObject(request);
    const name = cleanText(body?.name, LIMITS.courseName);
    const year = body?.year;
    const semester = body?.semester;

    if (!name || !isValidYear(year) || !isValidSemester(semester)) {
      return jsonError(
        'Dados inválidos. Confirma o nome, o ano e o semestre.',
        400
      );
    }

    const course = await prisma.course.create({
      data: { name, year, semester },
    });

    return NextResponse.json(serializeCourse(course));
  } catch (error) {
    logServerError('courses', error);
    return jsonError(
      clientFacingError(error, 'Erro ao criar a unidade curricular.'),
      500
    );
  }
}
