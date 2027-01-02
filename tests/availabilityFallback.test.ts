import test from "node:test";
import assert from "node:assert/strict";
import { filterItemsByServerAvailability } from "../functions/_shared/tvboxService.js";

function sampleItems(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: 1000 + i,
    media_type: "movie",
    title: `Movie ${i}`,
    poster_path: `/poster-${i}.jpg`,
    release_date: "2025-01-01",
    vote_count: 100,
    vote_average: 7.5,
  }));
}

test("keeps the TMDB list when no catalog adapter is available", async () => {
  const items = sampleItems(40);
  const out = await filterItemsByServerAvailability(
    items,
    "movie",
    "tmdb-key",
    12,
    { used: 0, max: 32 },
    undefined,
    32
  );
  assert.equal(out.length, 32);
  assert.deepEqual(out.map((item) => item.id), items.slice(0, 32).map((item) => item.id));
});

test("catalog-not-ready path also returns the full capped list", async () => {
  const items = sampleItems(25);
  const notReadyCatalog = { prepare: () => { throw new Error("should not query catalog"); } };
  const out = await filterItemsByServerAvailability(
    items,
    "tv",
    "tmdb-key",
    12,
    { used: 0, max: 32 },
    notReadyCatalog as any,
    32
  );
  assert.equal(out.length, 25);
  assert.equal(out[0].id, 1000);
});
