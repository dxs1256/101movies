export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export interface ApiRateLimitPolicy {
  bucket: string;
  limit: number;
  windowMs: number;
}

const MAX_BUCKETS = 10_000;
const STALE_BUCKET_MS = 24 * 60 * 60 * 1000;
const buckets = new Map<string, number[]>();

/**
 * Best-effort per-isolate sliding-window limiter.
 * Cloudflare may run several isolates per colo; this raises the bar and
 * caps abuse per isolate without requiring an external store.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now()
): RateLimitDecision {
  if (limit <= 0) {
    return { allowed: false, remaining: 0, retryAfterSec: Math.max(1, Math.ceil(windowMs / 1000)) };
  }
  let hits = buckets.get(key);
  if (!hits) {
    if (buckets.size >= MAX_BUCKETS) {
      for (const [k, v] of buckets) {
        const last = v.length ? v[v.length - 1] : 0;
        if (last < now - STALE_BUCKET_MS) buckets.delete(k);
      }
      if (buckets.size >= MAX_BUCKETS) {
        const oldest = buckets.keys().next().value;
        if (oldest !== undefined) buckets.delete(oldest);
      }
    }
    hits = [];
    buckets.set(key, hits);
  }
  const effectiveWindow = Math.min(windowMs, STALE_BUCKET_MS);
  const cutoff = now - effectiveWindow;
  let drop = 0;
  while (drop < hits.length && hits[drop] <= cutoff) drop++;
  if (drop > 0) hits.splice(0, drop);
  if (hits.length >= limit) {
    const retryAfterMs = hits[0] + effectiveWindow - now;
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil(retryAfterMs / 1000)),
    };
  }
  hits.push(now);
  return { allowed: true, remaining: limit - hits.length, retryAfterSec: 0 };
}

export function getApiRateLimitPolicy(pathname: string): ApiRateLimitPolicy | null {
  const p = pathname.toLowerCase();
  if (!p.startsWith("/api/")) return null;
  // Pairing has its own rate limit inside handlePairSyncCode (works in both
  // Cloudflare Functions and the Express dev server).
  if (p === "/api/sync/pair") return null;
  if (p === "/api/sync/code") return { bucket: "sync-code", limit: 20, windowMs: 60_000 };
  if (p.startsWith("/api/sync/")) return { bucket: "sync-state", limit: 120, windowMs: 60_000 };
  if (p === "/api/vod/resolve") return { bucket: "vod-resolve", limit: 30, windowMs: 60_000 };
  if (p.startsWith("/api/vod/proxy")) return { bucket: "vod-proxy", limit: 600, windowMs: 60_000 };
  if (p.startsWith("/api/danmu")) return { bucket: "danmu", limit: 60, windowMs: 60_000 };
  if (p.startsWith("/api/tmdb/")) return { bucket: "tmdb", limit: 180, windowMs: 60_000 };
  if (p.startsWith("/api/og")) return { bucket: "og", limit: 60, windowMs: 60_000 };
  return { bucket: "api-other", limit: 120, windowMs: 60_000 };
}

export function getClientIp(request: Request): string {
  const cf = request.headers.get("CF-Connecting-IP")?.trim();
  if (cf) return cf;
  const xff = request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim();
  return xff || "unknown";
}

export function resetRateLimitsForTests(): void {
  buckets.clear();
}
