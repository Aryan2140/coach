interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const MAX_STORE_ENTRIES = 2000;
const store = new Map<string, RateLimitBucket>();

function pruneExpired(nowMs: number): void {
  for (const [key, entry] of store.entries()) {
    if (entry.resetAt <= nowMs) {
      store.delete(key);
    }
  }
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.slice(0, 64);
  return 'unknown';
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  nowMs = Date.now()
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const existing = store.get(key);
  if (!existing || existing.resetAt <= nowMs) {
    if (store.size >= MAX_STORE_ENTRIES) {
      pruneExpired(nowMs);
      if (store.size >= MAX_STORE_ENTRIES) {
        const oldestKey = store.keys().next().value;
        if (oldestKey !== undefined) {
          store.delete(oldestKey);
        }
      }
    }
    store.set(key, { count: 1, resetAt: nowMs + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: 0,
    };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.count),
    retryAfterSeconds: 0,
  };
}

export function resetRateLimitStore(): void {
  store.clear();
}
