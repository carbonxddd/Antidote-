export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAfterSeconds: number;
}

export interface SlidingWindowRateLimiter {
  check: (key: string, nowMs?: number) => RateLimitDecision;
  reset: () => void;
}

/**
 * Lightweight, dependency-free in-memory sliding-window rate limiter per client key.
 * Automatically prunes stale buckets so memory stays bounded.
 */
export function createSlidingWindowRateLimiter(opts: {
  windowMs: number;
  maxRequests: number;
  maxBuckets?: number;
}): SlidingWindowRateLimiter {
  const { windowMs, maxRequests, maxBuckets = 2000 } = opts;
  const buckets = new Map<string, number[]>();

  const check = (key: string, nowMs = Date.now()): RateLimitDecision => {
    const cutoff = nowMs - windowMs;
    const existing = buckets.get(key) ?? [];
    const recent = existing.filter((ts) => ts > cutoff);

    if (recent.length >= maxRequests) {
      const oldest = recent[0] ?? nowMs;
      const resetAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
      buckets.set(key, recent);
      return {
        allowed: false,
        limit: maxRequests,
        remaining: 0,
        resetAfterSeconds,
      };
    }

    recent.push(nowMs);
    if (!buckets.has(key) && buckets.size >= maxBuckets) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey) buckets.delete(oldestKey);
    }
    buckets.set(key, recent);

    return {
      allowed: true,
      limit: maxRequests,
      remaining: Math.max(0, maxRequests - recent.length),
      resetAfterSeconds: Math.ceil(windowMs / 1000),
    };
  };

  const reset = () => {
    buckets.clear();
  };

  return { check, reset };
}
