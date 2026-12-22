import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { requireAdmin } from '@/lib/auth/guards';
import {
  jsonError,
  limitOrNull,
  logServerError,
  readJsonObject,
} from '@/lib/api';
import { clientFacingError } from '@/lib/http';
import { isUuid } from '@/lib/validation';
import {
  checkRoleChange,
  parseRole,
  roleLabel,
  serializeUser,
} from '@/lib/users';

const WRITE_LIMIT = 30;
const WRITE_WINDOW_MS = 60_000;

interface Params {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    const guard = await requireAdmin();
    if (guard.response) return guard.response;

    const limited = limitOrNull(
      `admin-users:${guard.user.id}`,
      WRITE_LIMIT,
      WRITE_WINDOW_MS
    );
    if (limited) return limited;

    const { id } = await params;
    if (!isUuid(id)) return jsonError('Utilizador não encontrado.', 404);

    const body = await readJsonObject(request);
    const role = parseRole(body?.role);
    if (!role) {
      return jsonError('Escolhe um cargo: ADMIN ou STUDENT.', 400);
    }

    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) return jsonError('Utilizador não encontrado.', 404);

    const check = await checkRoleChange(guard.user, target, role);
    if (!check.ok) return jsonError(check.error, 400);

    const updated = await prisma.user.update({
      where: { id },
      data: { role },
    });

    return NextResponse.json({
      user: serializeUser(updated),
      message: `${updated.email} é agora ${roleLabel(role)}.`,
    });
  } catch (error) {
    logServerError('admin/users/[id]', error);
    return jsonError(
      clientFacingError(error, 'Erro ao atualizar utilizador.'),
      500
    );
  }
}
