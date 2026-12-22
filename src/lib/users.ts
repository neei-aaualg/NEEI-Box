import { Role, type User } from '@prisma/client';
import prisma from '@/lib/db';

export type RoleChangeCheck = { ok: true } | { ok: false; error: string };

// Rules shared by every endpoint that changes a role: an admin cannot demote
// themselves, and the last remaining admin can never be demoted.
export async function checkRoleChange(
  actor: Pick<User, 'id'>,
  target: Pick<User, 'id' | 'role'> | null,
  nextRole: Role
): Promise<RoleChangeCheck> {
  if (!target || nextRole === Role.ADMIN || target.role !== Role.ADMIN) {
    return { ok: true };
  }

  if (target.id === actor.id) {
    return {
      ok: false,
      error: 'Não podes retirar a ti próprio o cargo de administrador.',
    };
  }

  const adminCount = await prisma.user.count({ where: { role: Role.ADMIN } });
  if (adminCount <= 1) {
    return {
      ok: false,
      error: 'Tem de haver pelo menos um administrador.',
    };
  }

  return { ok: true };
}

export function parseRole(value: unknown): Role | null {
  if (value === Role.ADMIN || value === Role.STUDENT) return value;
  return null;
}

export function serializeUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    created_at: user.createdAt.toISOString(),
  };
}

export function roleLabel(role: Role): string {
  return role === Role.ADMIN ? 'Administrador' : 'Estudante';
}
