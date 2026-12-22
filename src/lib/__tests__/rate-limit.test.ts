import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  rateLimit,
  clientIpFromHeaders,
  resetRateLimits,
} from '@/lib/rate-limit';

describe('rateLimit', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetRateLimits();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('allows the first requests within the limit', () => {
    for (let i = 0; i < 3; i++) {
      const result = rateLimit('ip-x', 3, 60_000);
      expect(result.allowed).toBe(true);
    }
  });

  it('blocks requests beyond the limit', () => {
    for (let i = 0; i < 3; i++) rateLimit('ip-x', 3, 60_000);
    const result = rateLimit('ip-x', 3, 60_000);
    expect(result.allowed).toBe(false);
    expect(result.retryAfterMs).toBeGreaterThan(0);
  });

  it('tracks different keys independently', () => {
    for (let i = 0; i < 5; i++) rateLimit('key-a', 5, 60_000);
    expect(rateLimit('key-a', 5, 60_000).allowed).toBe(false);
    expect(rateLimit('key-b', 5, 60_000).allowed).toBe(true);
  });

  it('resets the window after it expires', () => {
    rateLimit('ip-x', 1, 60_000);
    expect(rateLimit('ip-x', 1, 60_000).allowed).toBe(false);
    vi.advanceTimersByTime(61_000);
    expect(rateLimit('ip-x', 1, 60_000).allowed).toBe(true);
  });

  it('never allows when the limit is non-positive', () => {
    expect(rateLimit('ip-x', 0, 60_000)).toEqual({
      allowed: false,
      retryAfterMs: 60_000,
    });
  });

  it('sweeps expired windows once the sweep interval passes', () => {
    rateLimit('old', 1, 1_000);
    vi.advanceTimersByTime(61_000);
    rateLimit('trigger', 1, 1_000);
    // 'old' expired and was swept, so it starts a fresh window.
    expect(rateLimit('old', 1, 1_000).allowed).toBe(true);
  });

  it('clears every bucket when the key cap is reached', () => {
    for (let i = 0; i < 50_000; i++) rateLimit(`flood-${i}`, 1, 600_000);
    rateLimit('next', 1, 600_000);
    expect(rateLimit('flood-0', 1, 600_000).allowed).toBe(true);
  });
});

describe('clientIpFromHeaders', () => {
  it('prefers x-real-ip, which the reverse proxy sets itself', () => {
    expect(
      clientIpFromHeaders(
        new Headers({ 'x-real-ip': '5.6.7.8', 'x-forwarded-for': '1.1.1.1' })
      )
    ).toBe('5.6.7.8');
  });

  it('takes the rightmost x-forwarded-for hop, not the forgeable leftmost', () => {
    expect(
      clientIpFromHeaders(
        new Headers({ 'x-forwarded-for': '6.6.6.6, 1.2.3.4' })
      )
    ).toBe('1.2.3.4');
  });

  it('ignores an x-forwarded-for header with no usable hops', () => {
    expect(clientIpFromHeaders(new Headers({ 'x-forwarded-for': ' , ' }))).toBe(
      'unknown'
    );
  });

  it('returns unknown when no address is present', () => {
    expect(clientIpFromHeaders(new Headers())).toBe('unknown');
  });
});
