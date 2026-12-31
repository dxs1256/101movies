import test from "node:test";
import assert from "node:assert/strict";
import {
  clearProxyDnsCacheForTests,
  validateProxyTargetUrl,
  validateProxyTargetUrlResolved,
} from "../functions/_shared/vodProxy";

test("proxy target validation blocks non-public destinations and bad schemes", () => {
  const blocked = [
    "ftp://example.com/a.m3u8",
    "file:///etc/passwd",
    "http://localhost/a.m3u8",
    "http://foo.localhost/a.m3u8",
    "http://metadata.google.internal/computeMetadata/v1/",
    "http://127.0.0.1/a.m3u8",
    "http://10.0.0.5/a.m3u8",
    "http://172.16.3.4/a.m3u8",
    "http://192.168.1.10/a.m3u8",
    "http://169.254.169.254/latest/meta-data/",
    "http://100.64.0.1/a.m3u8",
    "http://[::1]/a.m3u8",
    "http://[::ffff:127.0.0.1]/a.m3u8",
    "http://[fc00::1]/a.m3u8",
    "http://[fe80::1]/a.m3u8",
    "http://2130706433/a.m3u8",
    "http://user:pass@example.com/a.m3u8",
  ];
  for (const url of blocked) {
    const res = validateProxyTargetUrl(url);
    assert.equal(res.ok, false, `expected blocked: ${url}`);
  }
});

test("proxy target validation enforces a port allowlist", () => {
  for (const url of [
    "http://example.com:22/a.m3u8",
    "http://example.com:6379/a.m3u8",
    "https://example.com:25/a.m3u8",
    "https://example.com:8081/a.m3u8",
  ]) {
    const res = validateProxyTargetUrl(url);
    assert.equal(res.ok, false, `expected blocked port: ${url}`);
    if (!res.ok) assert.equal(res.reason, "Blocked proxy port");
  }
  for (const url of [
    "https://cdn.example.com/live.m3u8",
    "http://cdn.example.com/live.m3u8",
    "https://cdn.example.com:443/live.m3u8",
    "http://cdn.example.com:8080/live.m3u8",
    "https://cdn.example.com:8443/live.m3u8",
    "https://cdn.example.com:2053/live.m3u8",
  ]) {
    const res = validateProxyTargetUrl(url);
    assert.equal(res.ok, true, `expected allowed: ${url}`);
  }
});

function stubDoh(answerFor: (host: string, type: string) => Array<{ type: number; data: string }>) {
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const u = new URL(String(input));
    assert.equal(u.origin + u.pathname, "https://cloudflare-dns.com/dns-query");
    assert.equal(init?.headers?.Accept, "application/dns-json");
    const host = u.searchParams.get("name") || "";
    const type = u.searchParams.get("type") || "A";
    return new Response(JSON.stringify({ Status: 0, Answer: answerFor(host, type) }), {
      status: 200,
      headers: { "content-type": "application/dns-json" },
    });
  }) as typeof fetch;
  return () => {
    globalThis.fetch = original;
    clearProxyDnsCacheForTests();
  };
}

test("hostnames resolving to private addresses are rejected", async () => {
  const restore = stubDoh((_host, type) =>
    type === "A" ? [{ type: 1, data: "10.1.2.3" }] : []
  );
  try {
    const res = await validateProxyTargetUrlResolved("https://rebind.example.com/live.m3u8");
    assert.equal(res.ok, false);
    if (!res.ok) assert.equal(res.reason, "Blocked proxy destination");
  } finally {
    restore();
  }
});

test("hostnames resolving only to public addresses are allowed", async () => {
  const restore = stubDoh((_host, type) =>
    type === "A"
      ? [{ type: 1, data: "93.184.216.34" }]
      : [{ type: 28, data: "2606:2800:220:1:248:1893:25c8:1946" }]
  );
  try {
    const res = await validateProxyTargetUrlResolved("https://cdn.example.com/live.m3u8?x=1");
    assert.equal(res.ok, true);
  } finally {
    restore();
  }
});

test("literal private IPs and blocked ports are rejected without DNS", async () => {
  const original = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = (async () => {
    fetchCalls++;
    throw new Error("DNS must not be queried for literal IPs");
  }) as typeof fetch;
  try {
    const literal = await validateProxyTargetUrlResolved("http://127.0.0.1:8080/a.m3u8");
    assert.equal(literal.ok, false);
    const port = await validateProxyTargetUrlResolved("https://cdn.example.com:22/a.m3u8");
    assert.equal(port.ok, false);
    if (!port.ok) assert.equal(port.reason, "Blocked proxy port");
    assert.equal(fetchCalls, 0);
  } finally {
    globalThis.fetch = original;
  }
});
