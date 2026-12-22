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

  it('evicts open windows before blocked ones when a store is full', () => {
    // A blocked account counter, then a flood of open IP-style windows in
    // the same (account) store.
    rateLimit('login:victim@ualg.pt', 1, 600_000);
    rateLimit('login:victim@ualg.pt', 1, 600_000);
    for (let i = 0; i < 49_999; i++) rateLimit(`upload:user-${i}`, 5, 600_000);
    rateLimit('trigger', 5, 600_000);
    expect(rateLimit('login:victim@ualg.pt', 1, 600_000).allowed).toBe(false);
    // The oldest open window was evicted and starts again from zero.
    for (let i = 0; i < 5; i++) {
      expect(rateLimit('upload:user-0', 5, 600_000).allowed).toBe(true);
    }
  });

  it('falls back to evicting blocked windows when nothing else is left', () => {
    for (let i = 0; i < 50_000; i++) {
      rateLimit(`acct-${i}`, 1, 600_000);
      rateLimit(`acct-${i}`, 1, 600_000);
    }
    rateLimit('trigger', 1, 600_000);
    expect(rateLimit('acct-0', 1, 600_000).allowed).toBe(true);
    expect(rateLimit('acct-49999', 1, 600_000).allowed).toBe(false);
  });

  it('keeps IP floods from evicting account counters', () => {
    rateLimit('login:victim@ualg.pt', 1, 600_000);
    for (let i = 0; i < 50_001; i++)
      rateLimit(`proxy:pages:10.${i}`, 5, 600_000);
    expect(rateLimit('login:victim@ualg.pt', 1, 600_000).allowed).toBe(false);
  });

  it('sweeps both stores on the regular interval', () => {
    rateLimit('login:x', 1, 1_000);
    rateLimit('login:ip:1.1.1.1', 1, 1_000);
    vi.advanceTimersByTime(61_000);
    rateLimit('trigger', 1, 1_000);
    expect(rateLimit('login:x', 1, 1_000).allowed).toBe(true);
    expect(rateLimit('login:ip:1.1.1.1', 1, 1_000).allowed).toBe(true);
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
