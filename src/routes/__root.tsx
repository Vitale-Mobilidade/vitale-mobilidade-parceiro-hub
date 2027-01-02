import { isMemberPrivatePath } from "@/lib/member-private-path";
import { startHeatmap } from "@/lib/heatmap-elements-client";
import { useEffect } from "react";
import type { ReactNode } from "react";
import type { QueryClient } from "@tanstack/react-query";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { QueryClientProvider } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  HeadContent,
  Outlet,
  Scripts,
  useRouter,
  useRouterState,
  Link,
} from "@tanstack/react-router";
import NotFound from "@/pages/NotFound";
import { captureQuizAttribution, preserveCampaignSearch } from "@/lib/quiz-attribution";
import { reportLovableError } from "@/lib/lovable-error-reporting";
import { NewsletterExitPopup } from "@/components/site/NewsletterExitPopup";
import { HotPipeWidget } from "@/components/site/HotPipeWidget";
import { siteAnalytics } from "@/lib/site-analytics";
import { isOffersGroupLanding } from "@/lib/offers-group-landing";
import { startLinksJourney, trackBioChoice, trackLinksConversion } from "@/lib/links-journey";
import { BIO_CHOICES } from "../../supabase/functions/_shared/links-journey";
import { googleAnalyticsDisabled, trackGooglePageView } from "@/lib/gtm-script";
import { safeVideos } from "@/lib/videos.functions";
import { SOCIAL_LINKS } from "@/lib/social-links";
import { SITE_DESCRIPTION, SITE_FOUNDER, SITE_NAME, SITE_ORGANIZATION_ID, SITE_URL, canonicalUrl } from "@/lib/seo";
import appCss from "../styles.css?url";

const TITLE = "Vitale Mobilidade | Escolher e acompanhar preços de bikes elétricas";
const DESCRIPTION =
  "Plataforma para quem quer escolher uma bike elétrica, entender preços e acompanhar o histórico de modelos no Brasil.";

// Organization factual e global; serviços específicos não são atribuídos a todas as páginas.
const ORG_JSONLD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": SITE_ORGANIZATION_ID,
  name: SITE_NAME,
  url: canonicalUrl("/"),
  description: SITE_DESCRIPTION,
  logo: `${SITE_URL}/logo-192.webp`,
  mainEntityOfPage: { "@id": canonicalUrl("/sobre") },
  founder: {
    "@type": "Person",
    name: SITE_FOUNDER.name,
    url: `${canonicalUrl("/sobre")}#${SITE_FOUNDER.anchor}`,
    sameAs: SITE_FOUNDER.profile,
  },
  sameAs: SOCIAL_LINKS.map((profile) => profile.url),
};

const SITE_JSONLD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE_NAME,
  url: canonicalUrl("/"),
  inLanguage: "pt-BR",
  publisher: { "@id": SITE_ORGANIZATION_ID },
};

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  search: { middlewares: [preserveCampaignSearch] },
  loader: ({ location }) =>
    location.pathname.startsWith("/admin") ||
    location.pathname.startsWith("/quiz") ||
    /^\/links\/?$/.test(location.pathname) ||
    isOffersGroupLanding(location.pathname) ||
    isMemberPrivatePath(location.pathname)
        ? { footerVideos: Promise.resolve([]) }
        : { footerVideos: safeVideos({ limit: 4 }) },
  beforeLoad: () => {
    // Salva a entrada antes de qualquer navegação cliente, incluindo até o Quiz.
    if (typeof window !== "undefined" && shouldCaptureQuizAttribution(window.location.pathname)) {
      captureQuizAttribution();
    }
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1.0" },
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { name: "author", content: "Vitale Mobilidade" },
      { name: "robots", content: "index, follow, max-image-preview:large" },
      { property: "og:locale", content: "pt_BR" },
      { property: "og:site_name", content: "Vitale Mobilidade" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
    ],
    scripts: [
      { type: "application/ld+json", children: JSON.stringify(ORG_JSONLD) },
      { type: "application/ld+json", children: JSON.stringify(SITE_JSONLD) },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFound,
  errorComponent: RootError,
});

// Emit the exact mobile picture source before framework modulepreloads, so the
// critical image does not wait behind the hydration graph on constrained networks.
const MOBILE_HERO_BY_PATH: Record<string, string> = {
  "/": "/vitale-hero-v2-mobile-20260929.avif",
  "/radar": "/vitale-hero-radar-2026-mobile-20260929.avif",
  "/conteudos": "/vitale-hero-radar-2026-mobile-20260929.avif",
  "/ferramentas": "/ferramentas-hero-mobile-20260929.avif",
};
function RootShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const mobileHero = MOBILE_HERO_BY_PATH[pathname.replace(/\/$/, "") || "/"];
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        {mobileHero && (
          <link
            rel="preload"
            as="image"
            href={mobileHero}
            type="image/avif"
            media="(max-width: 767px)"
            fetchPriority="high"
          />
        )}
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function shouldCaptureQuizAttribution(path: string) {
  return (
    !path.startsWith("/admin") && !isMemberPrivatePath(path) && !isOffersGroupLanding(path)
  );
}

function RootComponent() {
  const router = useRouter();
  const path = useRouterState({ select: (s) => s.location.pathname });
  const href = useRouterState({ select: (s) => s.location.href });
  const privateAccount = isMemberPrivatePath(path);
  const offersLanding = isOffersGroupLanding(path);
  const bioPage = /^\/links\/?$/.test(path);
  const hideAssistant =
    /^\/admin(?:\/|$)/i.test(path) ||
    path.startsWith("/quiz") ||
    privateAccount ||
    offersLanding ||
    bioPage;
  useEffect(
    () =>
      startHeatmap(
        window,
        document,
        `${import.meta.env.VITE_SUPABASE_URL ?? ""}/functions/v1/site-analytics`,
        import.meta.env.PROD && import.meta.env.VITE_HEATMAP_ENABLED !== "false",
      ),
    [path],
  );
  // Captura na hidratação e quando a navegação cliente muda a URL de entrada.
  useEffect(() => {
    startLinksJourney(() => import.meta.env.PROD && import.meta.env.VITE_LINKS_JOURNEY_ENABLED === "true" && import.meta.env.VITE_SITE_ANALYTICS_ENABLED !== "false" && !googleAnalyticsDisabled(), path, new URL(href, window.location.origin).search);
    if (shouldCaptureQuizAttribution(window.location.pathname)) captureQuizAttribution();
    if (!isMemberPrivatePath(window.location.pathname)) {
      siteAnalytics.pageView(window.location.href);
      trackGooglePageView(window.location.href);
    }
  }, [href, path]);
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(target instanceof HTMLAnchorElement)) return;
      const choice = BIO_CHOICES.find(c => c.id === target.dataset.bioChoice);
      if (event.isTrusted && choice) trackBioChoice(choice.id);
      siteAnalytics.bikeClick(window.location.href, target.href);
    };
    const onAuxClick = (event: MouseEvent) => {
      if (!event.isTrusted || event.button !== 1) return;
      const target = event.target instanceof Element ? event.target.closest("a[data-bio-choice]") : null;
      if (!(target instanceof HTMLAnchorElement)) return;
      const choice = BIO_CHOICES.find(c => c.id === target.dataset.bioChoice);
      if (choice) trackBioChoice(choice.id);
    };
    const onNewsletter = () => trackLinksConversion("newsletter_subscribed");
    window.addEventListener("vitale-newsletter-subscribed", onNewsletter);
    document.addEventListener("click", onClick, { capture: true });
    document.addEventListener("auxclick", onAuxClick, { capture: true });
    return () => { window.removeEventListener("vitale-newsletter-subscribed", onNewsletter); document.removeEventListener("click", onClick, { capture: true }); document.removeEventListener("auxclick", onAuxClick, { capture: true }); };
  }, []);
  return (
    <QueryClientProvider client={router.options.context.queryClient}>
      <a
        href="#conteudo-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-card focus:px-4 focus:py-3 focus:font-semibold focus:text-ink focus:shadow-lg"
      >
        Pular para o conteúdo
      </a>
      <div id="conteudo-principal" tabIndex={-1}>
        <Outlet />
      </div>
      {/* Launcher HotPipe: o script externo só é carregado após clique explícito. */}
      {!hideAssistant && (
        <div data-heatmap-private>
          <HotPipeWidget />
        </div>
      )}
      {!privateAccount && !offersLanding && !bioPage && <NewsletterExitPopup path={path} />}
    </QueryClientProvider>
  );
}

function RootError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  useEffect(() => {
    console.error(error);
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-foreground">
      <h1 className="text-2xl font-bold">This page didn't load</h1>
      <p className="text-muted-foreground">Algo deu errado. Tente novamente.</p>
      <div className="flex gap-3">
        <button
          type="button"
          className="rounded-md bg-primary px-4 py-2 text-primary-foreground"
          onClick={() => {
            router.invalidate();
            reset();
          }}
        >
          Try again
        </button>
        <Link to="/" className="rounded-md border border-border px-4 py-2">
          Go home
        </Link>
      </div>
    </div>
  );
}
