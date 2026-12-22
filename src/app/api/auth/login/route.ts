import { NextResponse } from 'next/server';
import { createAndSendOtp } from '@/lib/auth/otp';
import {
  jsonError,
  limitByIp,
  limitOrNull,
  logServerError,
  readJsonObject,
} from '@/lib/api';
import { clientFacingError } from '@/lib/http';
import { canRequestLogin, normalizeEmail } from '@/lib/validation';

// Codes per address per window, so nobody can flood a student's inbox.
const EMAIL_LIMIT = 5;
const EMAIL_WINDOW_MS = 15 * 60 * 1000;
// Codes per IP per window, so one client cannot cycle through addresses.
const IP_LIMIT = 20;
const IP_WINDOW_MS = 15 * 60 * 1000;

export async function POST(request: Request) {
  try {
    const ipLimited = limitByIp(request, 'login', IP_LIMIT, IP_WINDOW_MS);
    if (ipLimited) return ipLimited;

    const body = await readJsonObject(request);
    const email = normalizeEmail(body?.email);

    if (!email) {
      return jsonError('Indica o teu email.', 400);
    }

    if (!canRequestLogin(email)) {
      return jsonError(
        'Este email não é válido. Usa o formato aXXXXX@ualg.pt.',
        400
      );
    }

    const emailLimited = limitOrNull(
      `login:${email}`,
      EMAIL_LIMIT,
      EMAIL_WINDOW_MS
    );
    if (emailLimited) return emailLimited;

    const result = await createAndSendOtp(email);
    if (!result.success) {
      logServerError('auth/login', result.error);
      return jsonError(
        clientFacingError(
          result.error,
          'Não conseguimos enviar o código. Tenta outra vez dentro de momentos.'
        ),
        500
      );
    }

    return NextResponse.json(
      { message: 'Enviámos-te um código. Vê o teu email.' },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    logServerError('auth/login', error);
    return jsonError(
      clientFacingError(error, 'Erro interno do servidor.'),
      500
    );
  }
}
