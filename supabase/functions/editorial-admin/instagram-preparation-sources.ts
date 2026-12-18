import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import type { EditorialArticle } from "../_shared/editorial-contract.ts";

export const INSTAGRAM_PREPARATION_BATCH = 4;
type Pair = { video_id: string; article_id: string };
export type InstagramPreparationSource = {
  article: EditorialArticle;
  transcript: string;
};

/** Tick-local reads only. Keep final revision/eligibility checks at staging time. */
export async function readInstagramPreparationSources(
  db: SupabaseClient,
  pairs: Pair[],
) {
  if (
    pairs.length > INSTAGRAM_PREPARATION_BATCH ||
    pairs.some(
      (pair) =>
        !/^[A-Za-z0-9_-]{11}$/.test(pair.video_id) ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
          pair.article_id,
        ),
    )
  )
    throw Error("instagram_source_missing");
  const snapshots = new Map<string, InstagramPreparationSource>();
  if (!pairs.length) return snapshots;
  const ids = [...new Set(pairs.map((pair) => pair.article_id))];
  const videoIds = [...new Set(pairs.map((pair) => pair.video_id))];
  if (ids.length !== pairs.length || videoIds.length !== pairs.length)
    throw Error("instagram_source_missing");
  const [articles, eligible] = await Promise.all([
    db
      .from("editorial_articles")
      .select("*")
      .in("id", ids)
      .in("video_id", videoIds)
      .eq("status", "published")
      .limit(ids.length + 1),
    db
      .from("instagram_carousel_sources")
      .select("video_id,article_id,transcript")
      .in("article_id", ids)
      .in("video_id", videoIds)
      .limit(ids.length + 1),
  ]);
  if (
    articles.error ||
    eligible.error ||
    !Array.isArray(articles.data) ||
    !Array.isArray(eligible.data) ||
    articles.data.length > ids.length ||
    eligible.data.length > ids.length
  )
    throw Error("instagram_source_missing");
  for (const pair of pairs) {
    const matches = articles.data.filter(
      (row) =>
        row.id === pair.article_id &&
        row.video_id === pair.video_id &&
        row.status === "published",
    );
    const sources = eligible.data.filter(
      (row) =>
        row.article_id === pair.article_id && row.video_id === pair.video_id,
    );
    if (matches.length > 1 || sources.length > 1)
      throw Error("instagram_source_missing");
    // Missing/withdrawn sources fail when reached, without discarding earlier valid candidates.
    if (
      matches.length === 1 &&
      sources.length === 1 &&
      typeof sources[0].transcript === "string"
    )
      snapshots.set(pair.article_id, {
        article: matches[0] as EditorialArticle,
        transcript: sources[0].transcript,
      });
  }
  return snapshots;
}
