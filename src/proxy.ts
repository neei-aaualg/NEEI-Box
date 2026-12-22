import { NextResponse, type NextRequest } from 'next/server';
import { rateLimit, clientIpFromHeaders } from '@/lib/rate-limit';
import { retryAfterSeconds } from '@/lib/api';

const SESSION_COOKIE_NAME = '__Host-neei_box_session';

const PROTECTED_PAGE_PREFIXES = ['/courses', '/admin'];
const PUBLIC_API_PREFIXES = ['/api/auth', '/api/health'];
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function isProtectedPagePath(pathname: string): boolean {
  return PROTECTED_PAGE_PREFIXES.some((p) => matchesPrefix(pathname, p));
}

function isPublicApiPath(pathname: string): boolean {
  return PUBLIC_API_PREFIXES.some((p) => matchesPrefix(pathname, p));
}

type RateRule = {
  name: string;
  limit: number;
  windowMs: number;
  matches: (pathname: string, method: string) => boolean;
};

// Per-IP limits, checked in order; the first matching rule wins. Routes that
// need finer control (per email, per user) add their own limits on top.
export const RATE_LIMITS: RateRule[] = [
  {
    name: 'auth',
    limit: 10,
    windowMs: 60_000,
    matches: (p) => /^\/api\/auth\/(login|verify)(\/|$)/.test(p),
  },
  {
    name: 'upload',
    limit: 20,
    windowMs: 60_000,
    matches: (p) => matchesPrefix(p, '/api/materials/upload'),
  },
  {
    name: 'files',
    limit: 300,
    windowMs: 60_000,
    matches: (p) => matchesPrefix(p, '/api/files'),
  },
  {
    name: 'api-write',
    limit: 60,
    windowMs: 60_000,
    matches: (p, m) => matchesPrefix(p, '/api') && !SAFE_METHODS.has(m),
  },
  {
    name: 'api-read',
    limit: 120,
    windowMs: 60_000,
    matches: (p) => matchesPrefix(p, '/api'),
  },
  {
    name: 'pages',
    limit: 300,
    windowMs: 60_000,
    matches: () => true,
  },
];

export function getRateLimit(pathname: string, method = 'GET'): RateRule {
  return RATE_LIMITS.find((rule) => rule.matches(pathname, method))!;
}

// Rejects state-changing API calls sent from another site. The session cookie
// is SameSite=Lax, which already blocks most cross-site writes; this closes
// the remaining gaps (older browsers, same-site subdomains).
//
// Behind Traefik the server sees an internal URL (http://0.0.0.0:3000), so
// request.nextUrl cannot be compared with the browser's Origin. Fetch metadata
// is set by the browser and cannot be forged by a page, so it is checked first.
// Without it, Origin is compared with the public host the proxy forwarded.
function isCrossSiteWrite(request: NextRequest): boolean {
  if (SAFE_METHODS.has(request.method)) return false;

  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite) return fetchSite !== 'same-origin' && fetchSite !== 'none';

  const origin = request.headers.get('origin');
  if (!origin) return false;

  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return true;
  }

  const forwardedHost = request.headers
    .get('x-forwarded-host')
    ?.split(',')[0]
    ?.trim();
  const allowedHosts = [
    forwardedHost,
    request.headers.get('host'),
    request.nextUrl.host,
  ];
  return !allowedHosts.includes(originHost);
}

function jsonResponse(
  body: Record<string, string>,
  status: number,
  headers: Record<string, string> = {}
) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store', ...headers },
  });
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApi = matchesPrefix(pathname, '/api');
  const isAuthenticated = Boolean(
    request.cookies.get(SESSION_COOKIE_NAME)?.value
  );

  const rule = getRateLimit(pathname, request.method);
  const ip = clientIpFromHeaders(request.headers);
  const { allowed, retryAfterMs } = rateLimit(
    `proxy:${rule.name}:${ip}`,
    rule.limit,
    rule.windowMs
  );

  if (!allowed) {
    const seconds = retryAfterSeconds(retryAfterMs);
    return jsonResponse(
      { error: `Demasiados pedidos. Tenta outra vez daqui a ${seconds}s.` },
      429,
      { 'Retry-After': String(seconds) }
    );
  }

  if (isApi && isCrossSiteWrite(request)) {
    return jsonResponse({ error: 'Pedido de origem não permitida.' }, 403);
  }

  if (isApi && !isAuthenticated && !isPublicApiPath(pathname)) {
    return jsonResponse({ error: 'Não autorizado.' }, 401);
  }

  if (!isAuthenticated && isProtectedPagePath(pathname)) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  if (pathname === '/login' && request.nextUrl.searchParams.has('expired')) {
    const response = NextResponse.next();
    response.cookies.delete(SESSION_COOKIE_NAME);
    return response;
  }

  return NextResponse.next();
}

// Every API route, plus every page except build assets and files served
// from /public. API paths are listed on their own so uploaded files such as
// /api/files/x.png are never skipped by the static-asset exclusion.
export const config = {
  matcher: [
    '/api/:path*',
    '/((?!api/|_next/static|_next/image|favicon.ico|robots.txt|.*\\.(?:png|jpg|jpeg|gif|webp|avif|svg|ico|woff2?)$).*)',
  ],
};
