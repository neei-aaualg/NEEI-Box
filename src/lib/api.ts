import { NextResponse } from 'next/server';
import { rateLimit, clientIpFromHeaders } from '@/lib/rate-limit';

const NO_STORE = { 'Cache-Control': 'no-store' };

export function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status, headers: NO_STORE });
}

export function retryAfterSeconds(retryAfterMs: number | undefined) {
  return Math.max(1, Math.ceil((retryAfterMs ?? 1000) / 1000));
}

export function tooManyRequests(retryAfterMs: number | undefined) {
  const seconds = retryAfterSeconds(retryAfterMs);
  return NextResponse.json(
    { error: `Demasiados pedidos. Tenta outra vez daqui a ${seconds}s.` },
    {
      status: 429,
      headers: { ...NO_STORE, 'Retry-After': String(seconds) },
    }
  );
}

// Applies a rate limit and returns a 429 response when it is exceeded, or
// null when the request may continue.
export function limitOrNull(
  key: string,
  limit: number,
  windowMs: number
): NextResponse | null {
  const { allowed, retryAfterMs } = rateLimit(key, limit, windowMs);
  return allowed ? null : tooManyRequests(retryAfterMs);
}

export function limitByIp(
  request: Request,
  scope: string,
  limit: number,
  windowMs: number
): NextResponse | null {
  const ip = clientIpFromHeaders(request.headers);
  return limitOrNull(`${scope}:ip:${ip}`, limit, windowMs);
}

// Parses a JSON object body. Returns null for invalid JSON, arrays and
// primitives so handlers never have to guard against `body.x` on a string.
export async function readJsonObject(
  request: Request
): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

// Logs the real cause on the server. Responses only carry a generic message
// in production, so without this the container logs would show nothing.
export function logServerError(context: string, error: unknown) {
  const detail = error instanceof Error ? error.message : String(error);
  console.error(`[${context}] ${detail}`);
}
