import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  rateLimit,
  clientIpFromHeaders,
  resetRateLimits,
  normalizeIp,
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

  it('evicts only the oldest windows when the key cap is reached', () => {
    rateLimit('victim-old', 1, 600_000);
    for (let i = 0; i < 49_998; i++) rateLimit(`flood-${i}`, 1, 600_000);
    rateLimit('victim-new', 1, 600_000);
    rateLimit('trigger', 1, 600_000);
    // The oldest key was evicted, the newest one keeps its counter.
    expect(rateLimit('victim-old', 1, 600_000).allowed).toBe(true);
    expect(rateLimit('victim-new', 1, 600_000).allowed).toBe(false);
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

  it('groups IPv6 clients by /64 prefix', () => {
    expect(
      clientIpFromHeaders(new Headers({ 'x-real-ip': '2001:DB8:1:2:aaaa::1' }))
    ).toBe('2001:db8:1:2::/64');
    expect(normalizeIp('2001:db8::1')).toBe('2001:db8:0:0::/64');
    expect(normalizeIp('::1')).toBe('0:0:0:0::/64');
    expect(normalizeIp('2001:db8:1:2:3:4:5:6')).toBe('2001:db8:1:2::/64');
  });

  it('normalizes the forwarded hop too', () => {
    expect(
      clientIpFromHeaders(
        new Headers({ 'x-forwarded-for': '1.1.1.1, 2001:db8:9:9::5' })
      )
    ).toBe('2001:db8:9:9::/64');
  });

  it('returns unknown when no address is present', () => {
    expect(clientIpFromHeaders(new Headers())).toBe('unknown');
  });
});
