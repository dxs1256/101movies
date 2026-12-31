import test from "node:test";
import assert from "node:assert/strict";
import {
  VOD_PROXY_SECRET_MIN_LENGTH,
  createVodProxySigner,
  getVodProxySigningSecret,
} from "../functions/_shared/vodProxySign";

const GOOD = "0123456789abcdef0123456789abcdef";

test("proxy signing secret never falls back to public config values", () => {
  const prev = process.env.VOD_PROXY_SECRET;
  delete process.env.VOD_PROXY_SECRET;
  try {
    assert.equal(VOD_PROXY_SECRET_MIN_LENGTH, 32);
    assert.equal(
      getVodProxySigningSecret({
        TMDB_API_KEY: "t".repeat(64),
        VOD_SITES_JSON: "s".repeat(128),
      }),
      ""
    );
    assert.equal(getVodProxySigningSecret({ VOD_PROXY_SECRET: "short" }), "");
    assert.equal(getVodProxySigningSecret({ VOD_PROXY_SECRET: "x".repeat(31) }), "");
    assert.equal(
      getVodProxySigningSecret({ VOD_PROXY_SECRET: `  ${GOOD}  ` }),
      GOOD
    );
  } finally {
    if (prev !== undefined) process.env.VOD_PROXY_SECRET = prev;
  }
});

test("short secrets yield no signer; a 32+ char secret yields a signer", async () => {
  assert.equal(await createVodProxySigner("too-short"), null);
  const signer = await createVodProxySigner(GOOD);
  assert.ok(signer);
  const sig = await signer!.signExactUrl(
    "https://cdn.example/live.m3u8?token=abc",
    "manifest"
  );
  assert.equal(typeof sig, "string");
  assert.ok(sig.length > 10);
  assert.equal(
    await signer!.signExactUrl("https://cdn.example/live.m3u8?token=abc", "manifest"),
    sig
  );
});
