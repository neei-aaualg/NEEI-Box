export type RateLimitResult = {
  allowed: boolean;
  retryAfterMs?: number;
};

type WindowEntry = {
  count: number;
  limit: number;
  resetAt: number;
};

// In-memory fixed-window counters.
//
// The app runs as a single Next.js standalone container, so a process-local
// store is enough. If it ever runs on more than one instance, move this to a
// shared store such as Redis.
//
// Keys are split into two stores with their own caps: per-IP keys (cheap for
// an attacker to multiply) and per-account keys (email, user id). Flooding
// one store with new IPs can therefore never evict the counters that protect
// an account.
const ipBuckets = new Map<string, WindowEntry>();
const accountBuckets = new Map<string, WindowEntry>();

const MAX_BUCKETS = 50_000;
const EVICT_BATCH = 5_000;
const SWEEP_INTERVAL_MS = 60_000;
let lastSweep = Date.now();

function storeFor(key: string) {
  return key.startsWith('proxy:') || key.includes(':ip:')
    ? ipBuckets
    : accountBuckets;
}

// Drops expired windows. If a store is still full, evicts the oldest windows
// that are not currently blocking anyone, and only then the oldest blocked
// ones, so live limits are the last thing to go.
function sweep(store: Map<string, WindowEntry>, now: number) {
  for (const [key, entry] of store) {
    if (entry.resetAt <= now) store.delete(key);
  }
  if (store.size < MAX_BUCKETS) return;

  let toEvict = EVICT_BATCH;
  for (const [key, entry] of store) {
    if (toEvict <= 0) return;
    if (entry.count < entry.limit) {
      store.delete(key);
      toEvict--;
    }
  }
  for (const key of store.keys()) {
    if (toEvict-- <= 0) return;
    store.delete(key);
  }
}

function maybeSweep(store: Map<string, WindowEntry>, now: number) {
  if (now - lastSweep >= SWEEP_INTERVAL_MS) {
    lastSweep = now;
    sweep(ipBuckets, now);
    sweep(accountBuckets, now);
  } else if (store.size >= MAX_BUCKETS) {
    sweep(store, now);
  }
}

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  if (limit <= 0) return { allowed: false, retryAfterMs: windowMs };
  const now = Date.now();
  const store = storeFor(key);
  maybeSweep(store, now);

  const existing = store.get(key);
  if (!existing || existing.resetAt <= now) {
    store.set(key, { count: 1, limit, resetAt: now + windowMs });
    return { allowed: true };
  }

  if (existing.count >= limit) {
    return { allowed: false, retryAfterMs: existing.resetAt - now };
  }

  existing.count += 1;
  return { allowed: true };
}

export function resetRateLimits() {
  ipBuckets.clear();
  accountBuckets.clear();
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
