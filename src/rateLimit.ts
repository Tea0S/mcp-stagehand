/** In-memory request limits for the hosted MCP HTTP server. */

type Bucket = { tokens: number; updatedAt: number };

const buckets = new Map<string, Bucket>();

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSec: number };

/**
 * Token bucket. `capacity` is the burst, `perMinute` is the steady rate.
 * Keys are process-local, which matches the single MCP process on the server.
 */
export function takeRateLimit(
  key: string,
  opts: { capacity: number; perMinute: number },
  now = Date.now()
): RateLimitResult {
  const refillPerMs = opts.perMinute / 60_000;
  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = { tokens: opts.capacity, updatedAt: now };
    buckets.set(key, bucket);
  }
  const elapsed = Math.max(0, now - bucket.updatedAt);
  bucket.tokens = Math.min(opts.capacity, bucket.tokens + elapsed * refillPerMs);
  bucket.updatedAt = now;
  if (bucket.tokens < 1) {
    const retryAfterSec = Math.max(1, Math.ceil((1 - bucket.tokens) / refillPerMs / 1000));
    return { ok: false, retryAfterSec };
  }
  bucket.tokens -= 1;
  return { ok: true };
}

export function resetRateLimitForTests(): void {
  buckets.clear();
}

/** Hosted MCP: 120 requests/minute per caller, burst 40. */
export const MCP_HTTP_LIMIT = { capacity: 40, perMinute: 120 };

let upstreamPausedUntil = 0;

export function noteUpstreamStatus(status: number, retryAfterHeader: string | null): void {
  if (status !== 429) return;
  const seconds = Number(retryAfterHeader);
  const waitSec = Number.isFinite(seconds) && seconds > 0 ? seconds : 5;
  upstreamPausedUntil = Math.max(upstreamPausedUntil, Date.now() + Math.ceil(waitSec * 1000));
}

export function upstreamPauseRemainingMs(now = Date.now()): number {
  return Math.max(0, upstreamPausedUntil - now);
}

export function resetUpstreamPauseForTests(): void {
  upstreamPausedUntil = 0;
}
