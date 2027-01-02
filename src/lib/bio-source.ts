import {
  isBioSource,
  type BioSource,
} from "../../supabase/functions/_shared/links-journey";

export function bioSourceFromSearch(search: string): BioSource {
  const sources = [...new URLSearchParams(search)]
    .filter(([key]) => key.toLowerCase() === "utm_source")
    .map(([, value]) => value.trim().toLowerCase());
  return sources.length === 1 && isBioSource(sources[0]) ? sources[0] : "unknown";
}

export function bioEntryRedirect(url: URL, referrer: string | null): string | null {
  if (!/^\/links\/?$/.test(url.pathname)) return null;
  let host = "";
  try {
    const referringUrl = new URL(referrer ?? "");
    if (referringUrl.protocol === "https:") host = referringUrl.hostname;
  } catch {
    // Browsers can omit the referrer.
  }
  const referringSource = (["instagram", "tiktok"] as const).find(
    (channel) => host === `${channel}.com` || host.endsWith(`.${channel}.com`),
  );
  const search = new URLSearchParams(url.search);
  const taggedSource = bioSourceFromSearch(url.search);
  const source = referringSource ?? (taggedSource === "unknown" ? null : taggedSource);
  const sourceKeys = [...search.keys()].filter((key) => key.toLowerCase() === "utm_source");
  if (!source && sourceKeys.length <= 1) return null;
  if (source && sourceKeys.length === 1 && search.get("utm_source") === source) return null;
  for (const key of sourceKeys) search.delete(key);
  if (source) search.set("utm_source", source);
  const query = search.toString();
  return url.pathname + (query ? `?${query}` : "");
}
