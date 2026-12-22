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
import { isEmail, normalizeEmail } from '@/lib/validation';
import {
  checkRoleChange,
  parseRole,
  roleLabel,
  serializeUser,
} from '@/lib/users';

const WRITE_LIMIT = 30;
const WRITE_WINDOW_MS = 60_000;

export async function GET() {
  try {
    const guard = await requireAdmin();
    if (guard.response) return guard.response;

    const users = await prisma.user.findMany({
      orderBy: [{ role: 'asc' }, { createdAt: 'desc' }],
    });

    return NextResponse.json({ users: users.map(serializeUser) });
  } catch (error) {
    logServerError('admin/users', error);
    return jsonError(
      clientFacingError(error, 'Erro ao obter utilizadores.'),
      500
    );
  }
}

export async function POST(request: Request) {
  try {
    const guard = await requireAdmin();
    if (guard.response) return guard.response;

    const limited = limitOrNull(
      `admin-users:${guard.user.id}`,
      WRITE_LIMIT,
      WRITE_WINDOW_MS
    );
    if (limited) return limited;

    const body = await readJsonObject(request);
    const email = normalizeEmail(body?.email);
    const role = parseRole(body?.role);

    if (!email || !isEmail(email)) {
      return jsonError('Esse email não parece válido.', 400);
    }

    if (!role) {
      return jsonError('Escolhe um cargo: ADMIN ou STUDENT.', 400);
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    const check = await checkRoleChange(guard.user, existing, role);
    if (!check.ok) return jsonError(check.error, 400);

    const user = await prisma.user.upsert({
      where: { email },
      update: { role },
      create: { email, role },
    });

    return NextResponse.json({
      user: serializeUser(user),
      message: `${email} é agora ${roleLabel(role)}.`,
    });
  } catch (error) {
    logServerError('admin/users', error);
    return jsonError(
      clientFacingError(error, 'Erro ao atualizar utilizador.'),
      500
    );
  }
}
