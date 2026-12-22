import crypto from 'crypto';
import prisma from '@/lib/db';
import { sendOtpEmail } from './email';

function hashOtp(code: string): string {
  return crypto.createHash('sha256').update(code.trim()).digest('hex');
}

// Constant-time comparison to avoid timing attacks on OTP codes. Both inputs
// are the same-length hex digests, so timingSafeEqual is safe to use here.
function constantTimeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

export async function createAndSendOtp(
  email: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const normalizedEmail = email.trim().toLowerCase();

    const code = crypto.randomInt(100000, 1000000).toString();
    const tokenHash = hashOtp(code);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Only the newest code is valid.
    await prisma.otpToken.deleteMany({
      where: { email: normalizedEmail },
    });

    await prisma.otpToken.create({
      data: {
        email: normalizedEmail,
        tokenHash,
        expiresAt,
      },
    });

    await sendOtpEmail(normalizedEmail, code);

    return { success: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Falha ao gerar o código.';
    return { success: false, error: message };
  }
}

// Expected failures (no code, too many attempts, wrong code) come back as a
// result with a message for the user. Anything unexpected, such as a database
// error, is thrown so the route logs it and answers with a generic message.
export async function verifyOtpCode(
  email: string,
  code: string
): Promise<{ success: boolean; error?: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const tokenHash = hashOtp(code);
  const expired = {
    success: false,
    error: 'Código expirado ou inexistente. Pede um novo.',
  };

  const tokenRecord = await prisma.otpToken.findFirst({
    where: {
      email: normalizedEmail,
      expiresAt: { gt: new Date() },
    },
  });

  if (!tokenRecord) return expired;

  if (tokenRecord.attempts >= 5) {
    await prisma.otpToken.deleteMany({ where: { id: tokenRecord.id } });
    return {
      success: false,
      error: 'Demasiadas tentativas falhadas. Pede um novo código.',
    };
  }

  if (!constantTimeEqual(tokenRecord.tokenHash, tokenHash)) {
    // The attempts filter stops parallel guesses from going past the limit.
    await prisma.otpToken.updateMany({
      where: { id: tokenRecord.id, attempts: { lt: 5 } },
      data: { attempts: { increment: 1 } },
    });
    return { success: false, error: 'Código incorreto.' };
  }

  // Codes are single use. If two requests race, only the one that deletes the
  // row succeeds.
  const { count } = await prisma.otpToken.deleteMany({
    where: { id: tokenRecord.id },
  });
  return count === 1 ? { success: true } : expired;
}
