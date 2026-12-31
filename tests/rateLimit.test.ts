import test from "node:test";
import assert from "node:assert/strict";
import {
  checkRateLimit,
  getApiRateLimitPolicy,
  getClientIp,
  resetRateLimitsForTests,
} from "../functions/_shared/rateLimit";

test("sliding window allows up to limit then denies with retry-after", () => {
  resetRateLimitsForTests();
  const t0 = 1_000_000;
  for (let i = 0; i < 5; i++) {
    const d = checkRateLimit("unit:sliding", 5, 60_000, t0 + i);
    assert.equal(d.allowed, true);
    assert.equal(d.remaining, 4 - i);
  }
  const denied = checkRateLimit("unit:sliding", 5, 60_000, t0 + 10);
  assert.equal(denied.allowed, false);
  assert.equal(denied.remaining, 0);
  assert.ok(denied.retryAfterSec >= 1 && denied.retryAfterSec <= 60);
  // Once the oldest hit leaves the window, the bucket accepts again.
  assert.equal(checkRateLimit("unit:sliding", 5, 60_000, t0 + 60_001).allowed, true);
});

test("rate limit buckets are independent", () => {
  resetRateLimitsForTests();
  assert.equal(checkRateLimit("unit:a", 1, 60_000, 0).allowed, true);
  assert.equal(checkRateLimit("unit:a", 1, 60_000, 1).allowed, false);
  assert.equal(checkRateLimit("unit:b", 1, 60_000, 1).allowed, true);
});

test("API policies cover pairing, sync, and VOD buckets", () => {
  assert.equal(getApiRateLimitPolicy("/api/sync/pair"), null);
  assert.deepEqual(getApiRateLimitPolicy("/api/sync/code"), {
    bucket: "sync-code",
    limit: 20,
    windowMs: 60_000,
  });
  assert.equal(getApiRateLimitPolicy("/api/sync/state")?.limit, 120);
  assert.equal(getApiRateLimitPolicy("/api/vod/resolve")?.limit, 30);
  assert.equal(getApiRateLimitPolicy("/api/vod/proxy")?.limit, 600);
  assert.equal(getApiRateLimitPolicy("/api/unknown")?.bucket, "api-other");
  assert.equal(getApiRateLimitPolicy("/not-api"), null);
});

test("client IP prefers CF-Connecting-IP then first X-Forwarded-For hop", () => {
  const cf = new Request("https://app.example/api/x", {
    headers: { "CF-Connecting-IP": "203.0.113.7", "X-Forwarded-For": "1.1.1.1" },
  });
  assert.equal(getClientIp(cf), "203.0.113.7");
  const xff = new Request("https://app.example/api/x", {
    headers: { "X-Forwarded-For": "198.51.100.2, 10.0.0.1" },
  });
  assert.equal(getClientIp(xff), "198.51.100.2");
  assert.equal(getClientIp(new Request("https://app.example/api/x")), "unknown");
});
