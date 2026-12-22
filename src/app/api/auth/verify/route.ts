import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { verifyOtpCode } from '@/lib/auth/otp';
import { createSession } from '@/lib/auth/session';
import prisma from '@/lib/db';
import {
  jsonError,
  limitByIp,
  limitOrNull,
  logServerError,
  readJsonObject,
} from '@/lib/api';
import { clientFacingError } from '@/lib/http';
import {
  OTP_REGEX,
  canRequestLogin,
  getAdminEmails,
  normalizeEmail,
} from '@/lib/validation';

// Attempts per address per window. Together with the per-code attempt cap in
// verifyOtpCode this makes guessing a 6-digit code impractical.
const VERIFY_LIMIT = 10;
const VERIFY_WINDOW_MS = 15 * 60 * 1000;
const IP_LIMIT = 30;
const IP_WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  try {
    const ipLimited = limitByIp(request, 'verify', IP_LIMIT, IP_WINDOW_MS);
    if (ipLimited) return ipLimited;

    const body = await readJsonObject(request);
    const email = normalizeEmail(body?.email);
    const token = typeof body?.token === 'string' ? body.token.trim() : '';

    if (!email || !token) {
      return jsonError('Indica o email e o código.', 400);
    }

    if (!canRequestLogin(email) || !OTP_REGEX.test(token)) {
      return jsonError('Código inválido ou expirado. Pede um novo.', 400);
    }

    const emailLimited = limitOrNull(
      `verify:${email}`,
      VERIFY_LIMIT,
      VERIFY_WINDOW_MS
    );
    if (emailLimited) return emailLimited;

    const verification = await verifyOtpCode(email, token);
    if (!verification.success) {
      return jsonError(
        verification.error || 'Código inválido ou expirado. Pede um novo.',
        400
      );
    }

    const initialRole: Role = getAdminEmails().includes(email)
      ? Role.ADMIN
      : Role.STUDENT;

    const user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: { email, role: initialRole },
    });

    await createSession(user.id);

    return NextResponse.json(
      { success: true },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    logServerError('auth/verify', error);
    return jsonError(clientFacingError(error, 'Erro na autenticação.'), 500);
  }
}
