export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  maxTrackedKeys?: number;
}

/**
 * Lightweight, bounded sliding-window rate limiter suitable for public
 * zero-login endpoints without external infrastructure dependencies.
 */
export function createRateLimiter(options: RateLimiterOptions) {
  const { windowMs, maxRequests, maxTrackedKeys = 5000 } = options;
  const buckets = new Map<string, number[]>();

  function pruneExpired(now: number) {
    if (buckets.size <= maxTrackedKeys) return;
    const cutoff = now - windowMs;
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, fresh);
      }
    }
  }

  return {
    check(key: string, now: number = Date.now()): RateLimitResult {
      const normalizedKey = key.trim() || "unknown";
      const cutoff = now - windowMs;
      const existing = buckets.get(normalizedKey) ?? [];
      const active = existing.filter((timestamp) => timestamp > cutoff);

      if (active.length >= maxRequests) {
        buckets.set(normalizedKey, active);
        const oldestActive = active[0] ?? now;
        const retryAfterMs = Math.max(1000, oldestActive + windowMs - now);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
        };
      }

      active.push(now);
      buckets.set(normalizedKey, active);
      pruneExpired(now);

      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - active.length),
        retryAfterSeconds: 0,
      };
    },
  };
}
