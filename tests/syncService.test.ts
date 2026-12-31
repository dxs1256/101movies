import test from "node:test";
import assert from "node:assert/strict";
import {
  SYNC_CODE_ALPHABET,
  SYNC_CODE_LENGTH,
  clampProgressTimestamps,
  generateSyncCode,
  handlePairSyncCode,
  handleUpdateSyncState,
  isValidSyncCode,
  normalizeSyncCode,
  readSyncJsonBody,
} from "../functions/_shared/syncService";
import { resetRateLimitsForTests } from "../functions/_shared/rateLimit";

test("sync codes are 8 chars from a 32-symbol unambiguous alphabet", () => {
  assert.equal(SYNC_CODE_LENGTH, 8);
  assert.equal(SYNC_CODE_ALPHABET.length, 32);
  assert.ok(!/[01OI]/.test(SYNC_CODE_ALPHABET));
  for (let i = 0; i < 200; i++) {
    const code = generateSyncCode();
    assert.equal(code.length, 8);
    assert.match(code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
  }
});

test("sync code normalization and validation", () => {
  assert.equal(normalizeSyncCode(" abcd-2345 "), "ABCD2345");
  assert.equal(isValidSyncCode("abcd 2345"), true);
  assert.equal(isValidSyncCode("ABCD"), false);
  assert.equal(isValidSyncCode("ABCD234"), false);
  assert.equal(isValidSyncCode("ABCD23456"), false);
  assert.equal(isValidSyncCode("ABCD0234"), false);
  assert.equal(isValidSyncCode("ABCDO234"), false);
  assert.equal(isValidSyncCode(""), false);
  assert.equal(isValidSyncCode(null), false);
});

test("client progress timestamps are clamped to server time", () => {
  const now = 2_000_000;
  const items: any[] = [
    { id: "1", mediaType: "movie", title: "Future", watchProgress: { updatedAt: now + 999_999, currentTime: 12 } },
    { id: "2", mediaType: "movie", title: "Past", watchProgress: { updatedAt: now - 5, currentTime: 3 } },
    { id: "3", mediaType: "tv", title: "No progress" },
  ];
  const out = clampProgressTimestamps(items, now);
  assert.equal(out[0].watchProgress?.updatedAt, now);
  assert.equal(out[0].watchProgress?.currentTime, 12);
  assert.equal(out[1], items[1]);
  assert.equal(out[2], items[2]);
  assert.equal(items[0].watchProgress?.updatedAt, now + 999_999, "input must not be mutated");
});

test("readSyncJsonBody rejects malformed and empty JSON bodies", async () => {
  const malformed = await readSyncJsonBody(new Request("https://app.example/api/sync/state", { method: "POST", body: "{bad" }));
  assert.deepEqual(malformed, { ok: false, status: 400, error: "Invalid JSON body" });
  const empty = await readSyncJsonBody(new Request("https://app.example/api/sync/state", { method: "POST" }));
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.status, 400);
  const good = await readSyncJsonBody(new Request("https://app.example/api/sync/state", { method: "POST", body: "{\"a\":1}" }));
  assert.deepEqual(good, { ok: true, body: { a: 1 } });
  const huge = await readSyncJsonBody(new Request("https://app.example/api/sync/state", { method: "POST", body: "x".repeat(700_000) }));
  assert.equal(huge.ok, false);
  if (!huge.ok) assert.equal(huge.status, 413);
});

test("replace mode requires explicit confirmation before touching the database", async () => {
  const env: any = { allowMemoryFallback: true };
  const noConfirm = await handleUpdateSyncState(env, {
    groupId: "grp_12345",
    history: [],
    historyMode: "replace",
  });
  assert.equal(noConfirm.status, 400);
  assert.equal(noConfirm.body.error, "Replace mode requires confirmation.");
  const savedNoConfirm = await handleUpdateSyncState(env, {
    groupId: "grp_12345",
    savedMode: "replace",
  });
  assert.equal(savedNoConfirm.status, 400);
  // With confirmation the guard passes and the handler proceeds to the DB
  // lookup (404 here because the throwaway env has no group).
  const confirmed = await handleUpdateSyncState(env, {
    groupId: "grp_12345",
    history: [],
    historyMode: "replace",
    confirmReplace: true,
  });
  assert.equal(confirmed.status, 404);
});

test("pairing validates the 8-char format and rate limits per IP", async () => {
  resetRateLimitsForTests();
  const env: any = { allowMemoryFallback: true };
  const badFormat = await handlePairSyncCode(env, { code: "1234" }, "198.51.100.9");
  assert.equal(badFormat.status, 400);
  assert.equal(badFormat.body.error, "Please enter a valid pairing code.");
  let last: any = badFormat;
  for (let i = 0; i < 12; i++) {
    last = await handlePairSyncCode(env, { code: "ZZZZZZZZ" }, "198.51.100.9");
    if (last.status === 429) break;
  }
  assert.equal(last.status, 429);
  assert.equal(last.body.error, "Too many attempts. Please try again later.");
  assert.ok(Number(last.body.retryAfterSec) >= 1);
  // Another client IP is unaffected.
  const otherIp = await handlePairSyncCode(env, { code: "1234" }, "198.51.100.10");
  assert.equal(otherIp.status, 400);
  resetRateLimitsForTests();
});
