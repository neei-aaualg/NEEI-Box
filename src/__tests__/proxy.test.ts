import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy, getRateLimit, config } from '@/proxy';
import { resetRateLimits } from '@/lib/rate-limit';

const BASE = 'https://box.neei.online';

function makeRequest(
  pathname: string,
  {
    session = false,
    method = 'GET',
    headers = {} as Record<string, string>,
    ip = '203.0.113.1',
  } = {}
) {
  const h = new Headers({ 'x-real-ip': ip, ...headers });
  if (session) h.set('cookie', '__Host-neei_box_session=raw-token');
  return new NextRequest(`${BASE}${pathname}`, { method, headers: h });
}

beforeEach(() => resetRateLimits());

describe('auth gate', () => {
  it.each([
    '/api/materials/abc',
    '/api/files/foo.pdf',
    '/api/courses',
    '/api/admin/users',
  ])('rejects unauthenticated API calls to %s', async (path) => {
    const res = proxy(makeRequest(path));
    expect(res.status).toBe(401);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect((await res.json()).error).toBe('Não autorizado.');
  });

  it.each(['/api/auth/login', '/api/health'])(
    'lets %s through without a session',
    (path) => {
      expect(proxy(makeRequest(path)).status).toBe(200);
    }
  );

  it('does not treat look-alike prefixes as public', () => {
    expect(proxy(makeRequest('/api/authx')).status).toBe(401);
  });

  it.each(['/courses', '/courses/1', '/admin', '/admin/users', '/courses?p=2'])(
    'redirects %s to /login without a session',
    (path) => {
      const res = proxy(makeRequest(path));
      expect(res.status).toBe(307);
      expect(res.headers.get('location')).toBe(`${BASE}/login`);
    }
  );

  it('does not protect look-alike page prefixes', () => {
    expect(proxy(makeRequest('/coursesx')).status).toBe(200);
  });

  it('lets sessions through to protected pages and APIs', () => {
    expect(proxy(makeRequest('/courses', { session: true })).status).toBe(200);
    expect(proxy(makeRequest('/api/courses', { session: true })).status).toBe(
      200
    );
  });

  it('lets anyone see public pages', () => {
    expect(proxy(makeRequest('/')).status).toBe(200);
    expect(proxy(makeRequest('/login')).status).toBe(200);
  });

  it('clears the session cookie on /login?expired', () => {
    const res = proxy(makeRequest('/login?expired=1', { session: true }));
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toContain(
      '__Host-neei_box_session=;'
    );
  });
});

describe('cross-site write protection', () => {
  const write = (headers: Record<string, string>) =>
    proxy(
      makeRequest('/api/courses', { method: 'POST', session: true, headers })
    );

  it('allows same-origin writes', () => {
    expect(write({ origin: BASE }).status).toBe(200);
  });

  it('allows writes without Origin or fetch metadata (non-browser)', () => {
    expect(write({}).status).toBe(200);
    expect(write({ 'sec-fetch-site': 'same-origin' }).status).toBe(200);
  });

  it('blocks writes from another origin', () => {
    expect(write({ origin: 'https://evil.example' }).status).toBe(403);
  });

  it('blocks writes with a malformed Origin', () => {
    expect(write({ origin: 'not a url' }).status).toBe(403);
  });

  it('blocks cross-site writes flagged by fetch metadata', () => {
    expect(write({ 'sec-fetch-site': 'cross-site' }).status).toBe(403);
  });

  it('blocks same-site writes from another subdomain', () => {
    expect(write({ 'sec-fetch-site': 'same-site' }).status).toBe(403);
  });

  it('allows writes typed straight into the browser', () => {
    expect(write({ 'sec-fetch-site': 'none' }).status).toBe(200);
  });

  describe('behind a reverse proxy (internal URL)', () => {
    const internalWrite = (headers: Record<string, string>) =>
      proxy(
        new NextRequest('http://0.0.0.0:3000/api/auth/login', {
          method: 'POST',
          headers,
        })
      );

    it('allows same-origin browser writes', () => {
      expect(
        internalWrite({
          origin: BASE,
          host: 'box.neei.online',
          'sec-fetch-site': 'same-origin',
        }).status
      ).not.toBe(403);
    });

    it('matches Origin against the forwarded host without fetch metadata', () => {
      expect(
        internalWrite({
          origin: BASE,
          'x-forwarded-host': 'box.neei.online, proxy.internal',
        }).status
      ).not.toBe(403);
      expect(
        internalWrite({ origin: BASE, host: 'box.neei.online' }).status
      ).not.toBe(403);
    });

    it('still blocks other origins', () => {
      expect(
        internalWrite({
          origin: 'https://evil.example',
          host: 'box.neei.online',
          'x-forwarded-host': 'box.neei.online',
        }).status
      ).toBe(403);
      expect(
        internalWrite({
          origin: BASE,
          host: 'box.neei.online',
          'sec-fetch-site': 'cross-site',
        }).status
      ).toBe(403);
    });
  });

  it('never blocks reads', () => {
    const res = proxy(
      makeRequest('/api/courses', {
        session: true,
        headers: { origin: 'https://evil.example' },
      })
    );
    expect(res.status).toBe(200);
  });
});

describe('rate limiting', () => {
  it.each([
    ['/api/auth/login', 'POST', 'auth'],
    ['/api/auth/verify', 'POST', 'auth'],
    ['/api/materials/upload', 'POST', 'upload'],
    ['/api/files/a/b.pdf', 'GET', 'files'],
    ['/api/courses', 'POST', 'api-write'],
    ['/api/courses', 'DELETE', 'api-write'],
    ['/api/courses', 'GET', 'api-read'],
    ['/api/auth/logout', 'POST', 'api-write'],
    ['/', 'GET', 'pages'],
    ['/courses/1', 'GET', 'pages'],
  ])('maps %s %s to the %s rule', (path, method, name) => {
    expect(getRateLimit(path, method).name).toBe(name);
  });

  it('defaults to GET when no method is given', () => {
    expect(getRateLimit('/api/courses').name).toBe('api-read');
  });

  it('returns 429 with Retry-After once the limit is hit', async () => {
    for (let i = 0; i < 10; i++) {
      proxy(makeRequest('/api/auth/login', { method: 'POST' }));
    }
    const res = proxy(makeRequest('/api/auth/login', { method: 'POST' }));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await res.json()).error).toContain('Demasiados pedidos');
  });

  it('counts each client IP separately', () => {
    for (let i = 0; i < 10; i++) {
      proxy(makeRequest('/api/auth/login', { method: 'POST' }));
    }
    const other = proxy(
      makeRequest('/api/auth/login', { method: 'POST', ip: '198.51.100.7' })
    );
    expect(other.status).toBe(200);
  });

  it('rate limits pages too', () => {
    for (let i = 0; i < 300; i++) proxy(makeRequest('/'));
    expect(proxy(makeRequest('/')).status).toBe(429);
  });
});

describe('matcher', () => {
  const [apiMatcher, pageMatcher] = config.matcher;
  const pageRegex = new RegExp(`^${pageMatcher}$`);

  it('covers every API route, including uploaded images', () => {
    expect(apiMatcher).toBe('/api/:path*');
    expect(pageRegex.test('/api/files/u/a.png')).toBe(false);
  });

  it('covers pages but skips build output and public assets', () => {
    expect(pageRegex.test('/')).toBe(true);
    expect(pageRegex.test('/courses/abc')).toBe(true);
    expect(pageRegex.test('/_next/static/chunk.js')).toBe(false);
    expect(pageRegex.test('/neei-logo.png')).toBe(false);
    expect(pageRegex.test('/favicon.ico')).toBe(false);
  });
});
