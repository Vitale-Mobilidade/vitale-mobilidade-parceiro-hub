import { expect, it } from "vitest";
import proof from "../../artifacts/newsletter-agent-refined-proof.json";
import { newsletterDraftContentSchema } from "./newsletter-drafts";
import {
  newsletterSourceDigest,
  assertNewsletterSourceDigest,
  newsletterSourceDigestEnabled,
  type NewsletterDigestSource,
} from "./newsletter-source-digest";
import { newsletterSchedule } from "./newsletter-schedule";

const selection = newsletterDraftContentSchema.parse(proof.content);
const sources: NewsletterDigestSource[] = [
  ...selection.articles.map((a, i) => ({
    id: `article-${i}`,
    title: a.title,
    publishedSummary: `Texto já publicado para o artigo ${i}, com as condições preservadas integralmente.`,
  })),
  {
    id: "bike",
    title: selection.bike.title,
    publishedSummary:
      "A ficha informa a capacidade com as condições específicas do modelo.",
  },
  ...selection.videos.map((v, i) => ({ id: `video-${i}`, title: v.title })),
];

it("replaces all rejected prose with complete published summaries or title-only references", () => {
  const rejected = {
    ...selection,
    intro: "AFIRMAÇÃO REJEITADA",
    bike: { ...selection.bike, paragraphs: ["AFIRMAÇÃO REJEITADA"] },
  };
  const content = newsletterDraftContentSchema.parse(
    newsletterSourceDigest(rejected, sources),
  );
  expect(JSON.stringify(content)).not.toContain("AFIRMAÇÃO REJEITADA");
  expect(content.articles[0].paragraphs).toEqual([sources[0].publishedSummary]);
  expect(content.videos[0].paragraphs?.[0]).toContain(
    `“${selection.videos[0].title}”`,
  );
  expect(() => assertNewsletterSourceDigest(content, sources)).not.toThrow();
});

it.each(["subject", "headline", "preheader", "intro"] as const)(
  "rejects altered %s even with a valid mode marker",
  (field) => {
    const content = newsletterSourceDigest(selection, sources);
    expect(() =>
      assertNewsletterSourceDigest(
        {
          ...content,
          [field]: "Uma afirmação arbitrária sem fonte confiável.",
        },
        sources,
      ),
    ).toThrow("newsletter_digest_content_changed");
  },
);

it("rejects edited paragraphs, bullets, missing sources and repeated source IDs", () => {
  const content = newsletterSourceDigest(selection, sources);
  content.bike.bullets = ["Promessa que não está na ficha publicada."];
  expect(() => assertNewsletterSourceDigest(content, sources)).toThrow(
    "newsletter_digest_content_changed",
  );
  expect(() => newsletterSourceDigest(selection, sources.slice(1))).toThrow(
    "newsletter_digest_source_missing",
  );
  expect(() =>
    newsletterSourceDigest(selection, [...sources.slice(1), sources[1]]),
  ).toThrow("newsletter_digest_source_missing");
});

it("never truncates a summary and supports a reduced but genuine edition", () => {
  const reduced = {
    ...selection,
    articles: selection.articles.slice(0, 1),
    videos: selection.videos.slice(0, 1),
  };
  const input = sources
    .filter((s) => ["article-0", "bike", "video-0"].includes(s.id))
    .map((s) => ({
      ...s,
      publishedSummary:
        "Contexto publicado. ".repeat(80) +
        "A condição decisiva só está no final.",
    }));
  const content = newsletterSourceDigest(reduced, input);
  expect(content.articles).toHaveLength(1);
  expect(content.articles[0].paragraphs?.[0]).not.toContain(
    "Contexto publicado.",
  );
  expect(() => newsletterDraftContentSchema.parse(content)).not.toThrow();
});

it("enables automatic recovery from 18/12 and schedules validated digests", () => {
  expect(newsletterSourceDigestEnabled("2026-12-17")).toBe(false);
  expect(newsletterSourceDigestEnabled("2026-12-18")).toBe(true);
  const draft = {
    revision: 2,
    approved_revision: null,
    generation_mode: "fallback" as const,
    fingerprint: "validated",
    edition_day: "2026-12-21",
    content: { composition: "source_digest" },
  };
  expect(
    newsletterSchedule(draft, true, new Date("2026-12-20T12:00:00Z")).status,
  ).toBe("scheduled");
  expect(
    newsletterSchedule(
      { ...draft, schedule_hold: true },
      true,
      new Date("2026-12-20T12:00:00Z"),
    ).status,
  ).toBe("held");
});
