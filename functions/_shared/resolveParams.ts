// Canonical parameter handling for /api/vod/resolve.
// Keeping these normalizations shared between the endpoint and the edge cache
// key prevents cache-busting with junk/duplicate/unsorted parameters.

const MAX_DISABLED_SITE_IDS = 100;
const SITE_ID_RE = /^[A-Za-z0-9_-]{1,40}$/;

export function normalizeResolveKeyword(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

export function normalizeDisabledSiteIds(raw: unknown): string[] {
  if (typeof raw !== "string" || !raw) return [];
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const id = part.trim();
    if (SITE_ID_RE.test(id)) seen.add(id);
    if (seen.size >= MAX_DISABLED_SITE_IDS) break;
  }
  return Array.from(seen).sort();
}

export function canonicalResolveQuery(url: URL): URLSearchParams {
  const out = new URLSearchParams();
  out.set("type", url.searchParams.get("type") === "tv" ? "tv" : "movie");
  const id = (url.searchParams.get("id") || "").trim();
  out.set("id", /^\d{1,20}$/.test(id) ? id : "");
  const seasonRaw = (url.searchParams.get("season") || "").trim();
  if (/^\d{1,4}$/.test(seasonRaw)) {
    const season = Number.parseInt(seasonRaw, 10);
    if (season > 0) out.set("season", String(season));
  }
  const wd = normalizeResolveKeyword(url.searchParams.get("wd"));
  if (wd) out.set("wd", wd);
  const disabled = normalizeDisabledSiteIds(url.searchParams.get("disabled"));
  if (disabled.length) out.set("disabled", disabled.join(","));
  if (url.searchParams.get("raw") === "1") out.set("raw", "1");
  return out;
}
