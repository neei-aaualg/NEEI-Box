import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  jsonError,
  limitByIp,
  limitOrNull,
  logServerError,
  readJsonObject,
  retryAfterSeconds,
  tooManyRequests,
} from '@/lib/api';
import { resetRateLimits } from '@/lib/rate-limit';

beforeEach(() => resetRateLimits());

describe('jsonError', () => {
  it('returns the message with the status and no-store caching', async () => {
    const res = jsonError('Falhou.', 418);
    expect(res.status).toBe(418);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ error: 'Falhou.' });
  });
});

describe('retryAfterSeconds', () => {
  it('rounds up and never goes below one second', () => {
    expect(retryAfterSeconds(1500)).toBe(2);
    expect(retryAfterSeconds(10)).toBe(1);
    expect(retryAfterSeconds(undefined)).toBe(1);
  });
});

describe('tooManyRequests', () => {
  it('returns 429 with a Retry-After header', async () => {
    const res = tooManyRequests(4200);
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('5');
    expect((await res.json()).error).toContain('5s');
  });
});

describe('limitOrNull', () => {
  it('returns null while under the limit and 429 after', () => {
    expect(limitOrNull('k', 1, 60_000)).toBeNull();
    expect(limitOrNull('k', 1, 60_000)?.status).toBe(429);
  });
});

describe('limitByIp', () => {
  it('keys the limit by client IP and scope', () => {
    const req = () =>
      new Request('http://localhost', { headers: { 'x-real-ip': '9.9.9.9' } });
    expect(limitByIp(req(), 'scope', 1, 60_000)).toBeNull();
    expect(limitByIp(req(), 'scope', 1, 60_000)?.status).toBe(429);
    expect(limitByIp(req(), 'other', 1, 60_000)).toBeNull();
  });
});

describe('readJsonObject', () => {
  const req = (body: string) =>
    new Request('http://localhost', { method: 'POST', body });

  it('returns plain objects', async () => {
    expect(await readJsonObject(req('{"a":1}'))).toEqual({ a: 1 });
  });

  it.each(['not json', '[1,2]', '"text"', 'null', '42'])(
    'returns null for %s',
    async (body) => {
      expect(await readJsonObject(req(body))).toBeNull();
    }
  );
});

describe('logServerError', () => {
  it('logs Error messages and other values with a context tag', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    logServerError('ctx', new Error('boom'));
    logServerError('ctx', 'plain');
    expect(spy).toHaveBeenNthCalledWith(1, '[ctx] boom');
    expect(spy).toHaveBeenNthCalledWith(2, '[ctx] plain');
    spy.mockRestore();
  });
});
