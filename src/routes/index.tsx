import { memberPublicNavigationEnabled } from "@/lib/member-accounts-feature";
import { createFileRoute } from "@tanstack/react-router";
import { getPublicBikeListings } from "@/lib/bike-classifieds.functions";
import HomeB2C from "@/pages/HomeB2C";
import { pageHead, SITE_DESCRIPTION } from "@/lib/seo";
import { getHomeCards } from "@/lib/home-cards.functions";
import { getPublishedArticles } from "@/lib/editorial.functions";

// Etapa 5 (rascunho): Home B2C. A Home legada de consultoria segue em src/pages/Index.tsx.
export const Route = createFileRoute("/")({
  // Deferred SSR: hero/navigation never wait for optional public data. Each
  // section streams its server-rendered HTML as its own read settles.
  loader: () => ({
    cards: getHomeCards().catch(() => ({ ok: false as const })),
    articles: getPublishedArticles().catch(() => null),
    classifieds: memberPublicNavigationEnabled
      ? getPublicBikeListings({ data: { limit: 3, offset: 0 } }).catch(() => ({
          ok: false as const,
          items: [],
          total: 0,
        }))
      : Promise.resolve({ ok: true as const, items: [], total: 0 }),
  }),
  head: () =>
    pageHead({
      path: "/",
      title: "Vitale Mobilidade | Testes e preços de bikes elétricas",
      description: SITE_DESCRIPTION,
      ogTitle: "Encontre a bike elétrica certa para você",
      ogDescription:
        "Quiz de perfil, Radar com histórico de preços e bikes elétricas monitoradas no Brasil.",
      image: {
        url: "https://vitalemobilidade.com/og/vitale-home-20260930-1200x630.jpg",
        width: 1200,
        height: 630,
        type: "image/jpeg",
        alt: "Ciclista em bicicleta elétrica — Vitale Mobilidade",
      },
    }),
  component: HomeB2C,
});
