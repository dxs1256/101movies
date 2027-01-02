import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Regression guards for the sparse-homepage cache bug: the early-fetch inline
// script in index.html and the client API (src/api.ts) must agree on the same
// localStorage prefix and list-endpoint version, and both must have moved past
// the versions whose public cache entries were poisoned by pre-fix empty lists.
const root = resolve(import.meta.dirname, "..");
const html = readFileSync(resolve(root, "index.html"), "utf8");
const apiSource = readFileSync(resolve(root, "src", "api.ts"), "utf8");

function capture(source: string, re: RegExp, label: string): string {
  const m = source.match(re);
  assert.ok(m, `expected to find ${label}`);
  return m![1];
}

test("index.html early fetch uses the same cache prefix as src/api.ts", () => {
  const htmlPrefix = capture(html, /getItem\("(api_cache_v\d+):" \+ u\)/, "inline cache prefix");
  const apiPrefix = capture(apiSource, /const API_LS_PREFIX = "([^"]+)";/, "API_LS_PREFIX");
  assert.equal(htmlPrefix + ":", apiPrefix);
  assert.ok(apiPrefix >= "api_cache_v9:", `expected cache prefix bumped to at least v9, got ${apiPrefix}`);
});

test("early fetch and API client share the same list endpoint version", () => {
  const htmlVersion = capture(html, /\?genre=" \+ encodeURIComponent\(r\) \+ "&v=(\d+)" : "\?v=(\d+)"/, "inline list version");
  const apiVersion = capture(apiSource, /const TMDB_LIST_API_VERSION = "(\d+)";/, "TMDB_LIST_API_VERSION");
  assert.equal(htmlVersion, apiVersion);
  assert.ok(Number(apiVersion) >= 9, `expected list API version bumped to at least 9, got ${apiVersion}`);
});

test("early fetch checks the cache prefix it actually preloads", () => {
  const checked = capture(html, /getItem\("(api_cache_v\d+):" \+ u\)/, "inline cache lookup prefix");
  assert.ok(html.includes(`localStorage.getItem("${checked}:" + u)`));
  assert.ok(!html.includes("api_cache_v7:"), "inline script must not read the retired v7 cache prefix");
});
