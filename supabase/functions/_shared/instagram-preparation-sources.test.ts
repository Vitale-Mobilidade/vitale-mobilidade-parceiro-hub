import { createClient } from "@supabase/supabase-js";
import { expect, it, vi } from "vitest";
import { readInstagramPreparationSources } from "../editorial-admin/instagram-preparation-sources.ts";

const pairs = Array.from({ length: 4 }, (_, i) => ({
  video_id: `video00000${i}`,
  article_id: `65a38b00-727c-4f19-86a6-0926c8de930${i}`,
}));
const articles = pairs.map((pair) => ({
  id: pair.article_id,
  video_id: pair.video_id,
  status: "published",
  revision: 1,
}));
const eligible = pairs.map((pair) => ({
  ...pair,
  transcript: `Fonte ${pair.video_id}`,
}));
function fixture(
  rows: unknown = articles,
  sources: unknown = eligible,
  failure = "",
) {
  const fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    const table = url.pathname.split("/").at(-1)!;
    expect(url.searchParams.get("limit")).toBe("5");
    expect(url.searchParams.get("video_id")).toContain("in.(");
    if (table === failure)
      return Response.json({ message: "unavailable" }, { status: 403 });
    if (table === "editorial_articles") {
      expect(url.searchParams.get("status")).toBe("eq.published");
      expect(url.searchParams.get("id")).toContain(pairs[0].article_id);
      return Response.json(rows);
    }
    expect(table).toBe("instagram_carousel_sources");
    expect(url.searchParams.get("select")).toBe(
      "video_id,article_id,transcript",
    );
    expect(url.searchParams.get("article_id")).toContain(pairs[3].article_id);
    return Response.json(sources);
  });
  const db = createClient("https://db.invalid", "test", { global: { fetch } });
  return { db, fetch };
}

it("reads four exact pairs in two bounded requests regardless of result order", async () => {
  const f = fixture([...articles].reverse(), [...eligible].reverse());
  const result = await readInstagramPreparationSources(f.db, pairs);
  expect(f.fetch).toHaveBeenCalledTimes(2);
  expect([...result.keys()]).toEqual(pairs.map((p) => p.article_id));
  for (const pair of pairs)
    expect(result.get(pair.article_id)).toMatchObject({
      article: { id: pair.article_id, video_id: pair.video_id },
      transcript: `Fonte ${pair.video_id}`,
    });
});

it("does not mix articles and transcripts belonging to different videos", async () => {
  const f = fixture(
    articles,
    eligible.map((row, i) =>
      i === 0 ? { ...row, video_id: pairs[1].video_id } : row,
    ),
  );
  const result = await readInstagramPreparationSources(f.db, pairs);
  expect(result.has(pairs[0].article_id)).toBe(false);
  expect(result.size).toBe(3);
});

it("keeps earlier valid candidates while a withdrawn article remains unavailable", async () => {
  const f = fixture(articles.slice(0, 3));
  const result = await readInstagramPreparationSources(f.db, pairs);
  expect(result.size).toBe(3);
  expect(result.has(pairs[3].article_id)).toBe(false);
});

it.each(["editorial_articles", "instagram_carousel_sources"])(
  "fails closed on %s read errors",
  async (failure) => {
    const f = fixture(articles, eligible, failure);
    await expect(readInstagramPreparationSources(f.db, pairs)).rejects.toThrow(
      "instagram_source_missing",
    );
  },
);

it.each([null, {}, [...articles, articles[0]], [articles[0], articles[0]]])(
  "rejects invalid or duplicated article results",
  async (rows) => {
    const f = fixture(rows);
    await expect(readInstagramPreparationSources(f.db, pairs)).rejects.toThrow(
      "instagram_source_missing",
    );
  },
);

it("does not trust an unpublished row or a non-string transcript", async () => {
  const f = fixture(
    articles.map((row, i) => (i === 0 ? { ...row, status: "draft" } : row)),
    eligible.map((row, i) => (i === 1 ? { ...row, transcript: null } : row)),
  );
  const result = await readInstagramPreparationSources(f.db, pairs);
  expect(result.has(pairs[0].article_id)).toBe(false);
  expect(result.has(pairs[1].article_id)).toBe(false);
});

it("rejects oversized/invalid batches before requesting and skips empty batches", async () => {
  const f = fixture();
  expect((await readInstagramPreparationSources(f.db, [])).size).toBe(0);
  await expect(
    readInstagramPreparationSources(f.db, [...pairs, pairs[0]]),
  ).rejects.toThrow();
  await expect(
    readInstagramPreparationSources(f.db, [
      { ...pairs[0], video_id: "../invalid" },
    ]),
  ).rejects.toThrow();
  expect(f.fetch).not.toHaveBeenCalled();
});
