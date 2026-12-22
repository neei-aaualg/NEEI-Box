import type { NextResponse } from 'next/server';
import type { User } from '@prisma/client';
import { getCurrentUser } from '@/lib/auth/session';
import { jsonError } from '@/lib/api';

type GuardResult =
  | { user: User; response?: undefined }
  | { user?: undefined; response: NextResponse };

export async function requireUser(): Promise<GuardResult> {
  const user = await getCurrentUser();
  if (!user) return { response: jsonError('Não autorizado.', 401) };
  return { user };
}

export async function requireAdmin(): Promise<GuardResult> {
  const user = await getCurrentUser();
  if (!user) return { response: jsonError('Não autorizado.', 401) };
  if (user.role !== 'ADMIN') {
    return { response: jsonError('Só administradores podem fazer isto.', 403) };
  }
  return { user };
}
