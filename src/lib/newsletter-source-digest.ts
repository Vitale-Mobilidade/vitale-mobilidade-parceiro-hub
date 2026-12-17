import { numberNewsletterSubject, type NewsletterContent } from "./newsletter";

// Roll out with the owner-authorized automatic recovery of the 18/12 edition.
export const NEWSLETTER_SOURCE_DIGEST_START = "2026-12-18";
export const newsletterSourceDigestEnabled = (day: string) =>
  day >= NEWSLETTER_SOURCE_DIGEST_START;

export type NewsletterDigestSource = {
  id: string;
  title: string;
  publishedSummary?: string | null;
};

const clip = (value: string, length: number) =>
  value.length <= length
    ? value
    : value.slice(0, length - 1).replace(/\s+\S*$/, "") + "…";

/** No model output, transcript interpretation or rejected copy enters this path. */
export function newsletterSourceDigest(
  selection: NewsletterContent,
  sources: NewsletterDigestSource[],
): NewsletterContent {
  const ids = [
    ...selection.articles.map((_, i) => `article-${i}`),
    "bike",
    ...selection.videos.map((_, i) => `video-${i}`),
  ];
  if (
    sources.length !== ids.length ||
    new Set(sources.map((s) => s.id)).size !== ids.length ||
    ids.some((id) => !sources.some((s) => s.id === id && s.title.trim()))
  )
    throw new Error("newsletter_digest_source_missing");
  const source = (id: string) => sources.find((s) => s.id === id)!;
  const copy = (id: string) => {
    const s = source(id);
    const summary = s.publishedSummary?.trim();
    // Never truncate a published statement: its qualification may be at the end.
    const paragraph =
      summary && summary.length >= 20 && summary.length <= 880
        ? summary
        : id === "bike"
          ? `Conheça a ficha de ${s.title} no Radar da Vitale.`
          : `Acompanhe ${id.startsWith("video-") ? "no canal" : "no site"} da Vitale: “${s.title}”.`;
    return { title: s.title, paragraphs: [paragraph], bullets: [] };
  };
  const lead = source("article-0").title;
  const subject = clip(`O Giro da Vitale: ${lead}`, 70);
  return {
    ...selection,
    composition: "source_digest",
    subject: numberNewsletterSubject(subject, selection.editionNumber ?? 1),
    headline: clip(lead, 100),
    preheader: clip(
      `Nesta edição do Giro: ${(sources.find((s) => s.id === "article-1") ?? source("article-0")).title}`,
      150,
    ),
    intro: `Nesta edição: ${sources
      .filter((s) => s.id.startsWith("article-"))
      .map((s) => `“${s.title}”`)
      .join("; ")}. A seleção também traz vídeos do canal e o Radar de preços.`,
    articles: selection.articles.map((item, i) => ({
      ...item,
      ...copy(`article-${i}`),
    })),
    bike: { ...selection.bike, ...copy("bike") },
    videos: selection.videos.map((item, i) => ({
      ...item,
      ...copy(`video-${i}`),
    })),
  };
}

/** The marker alone never authorizes delivery: compare all displayed prose. */
export function assertNewsletterSourceDigest(
  content: NewsletterContent,
  sources: NewsletterDigestSource[],
) {
  const expected = newsletterSourceDigest(content, sources);
  const prose = (c: NewsletterContent) => ({
    subject: c.subject,
    headline: c.headline,
    preheader: c.preheader,
    intro: c.intro,
    sections: [...c.articles, c.bike, ...c.videos].map((s) => ({
      title: s.title,
      paragraphs: s.paragraphs,
      bullets: s.bullets,
    })),
  });
  if (JSON.stringify(prose(content)) !== JSON.stringify(prose(expected)))
    throw new Error("newsletter_digest_content_changed");
}

export function newsletterDeliveryMode(
  content: NewsletterContent,
  mode?: string,
) {
  return mode === "human"
    ? mode
    : content.composition === "source_digest"
      ? "source_digest"
      : mode;
}
