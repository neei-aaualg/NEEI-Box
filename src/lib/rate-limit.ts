export type RateLimitResult = {
  allowed: boolean;
  retryAfterMs?: number;
};

type WindowEntry = {
  count: number;
  resetAt: number;
};

// In-memory fixed-window counters keyed by identifier (IP, email, user id).
//
// The app runs as a single Next.js standalone container, so a process-local
// store is enough. If it ever runs on more than one instance, move this to a
// shared store such as Redis.
const buckets = new Map<string, WindowEntry>();

// Hard cap on tracked keys so a flood of identifiers cannot grow the map
// without bound. At the cap only the oldest windows are evicted (a Map keeps
// insertion order); live counters are never wiped all at once, so filling the
// map cannot be used to reset someone else's limit.
const MAX_BUCKETS = 50_000;
const EVICT_BATCH = 5_000;
const SWEEP_INTERVAL_MS = 60_000;
let lastSweep = Date.now();

function sweepExpired(now: number) {
  if (now - lastSweep < SWEEP_INTERVAL_MS && buckets.size < MAX_BUCKETS) {
    return;
  }
  lastSweep = now;
  for (const [key, entry] of buckets) {
    if (entry.resetAt <= now) buckets.delete(key);
  }
  if (buckets.size < MAX_BUCKETS) return;
  let toEvict = EVICT_BATCH;
  for (const key of buckets.keys()) {
    if (toEvict-- <= 0) break;
    buckets.delete(key);
  }
}

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  if (limit <= 0) return { allowed: false, retryAfterMs: windowMs };
  const now = Date.now();
  sweepExpired(now);

  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }

  if (existing.count >= limit) {
    return { allowed: false, retryAfterMs: existing.resetAt - now };
  }

  existing.count += 1;
  return { allowed: true };
}

export function resetRateLimits() {
  buckets.clear();
}

// Resolves the client address behind the reverse proxy (Traefik on Coolify).
// X-Real-IP is set by the proxy itself, so it is preferred. For
// X-Forwarded-For the rightmost entry is the one the proxy appended; the
// leftmost entries come from the client and can be forged to dodge limits.
export function clientIpFromHeaders(headers: Headers): string {
  const realIp = headers.get('x-real-ip')?.trim();
  if (realIp) return normalizeIp(realIp);

  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const hops = forwarded
      .split(',')
      .map((hop) => hop.trim())
      .filter(Boolean);
    if (hops.length > 0) return normalizeIp(hops[hops.length - 1]);
  }

  return 'unknown';
}

// One IPv6 client usually controls a whole /64, so limits are keyed on that
// prefix; otherwise rotating the interface id would give unlimited attempts.
export function normalizeIp(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [head, tail = ''] = ip.toLowerCase().split('::');
  const headParts = head ? head.split(':') : [];
  const tailParts = tail ? tail.split(':') : [];
  const missing = Math.max(0, 8 - headParts.length - tailParts.length);
  const groups = [...headParts, ...Array(missing).fill('0'), ...tailParts];
  return `${groups.slice(0, 4).join(':')}::/64`;
}
