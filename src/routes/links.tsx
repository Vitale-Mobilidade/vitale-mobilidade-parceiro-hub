import { createFileRoute, Link } from "@tanstack/react-router";
import { Bike, MessageCircle, Play, Radar } from "lucide-react";
import type { ReactNode } from "react";
import { externalLinkProps } from "@/lib/external-link";
import {
  canonicalUrl,
  pageHead,
  serializeJsonLd,
  SITE_ORGANIZATION_ID,
} from "@/lib/seo";
import { YOUTUBE_CHANNEL } from "@/lib/social-links";
import "./-links.css";

const title = "Links da Vitale Mobilidade | Bikes elétricas";
const description =
  "Radar de preços, Quiz da bike ideal, grupo de ofertas no WhatsApp e vídeos completos no YouTube. Acesse os links da Vitale Mobilidade.";

export const Route = createFileRoute("/links")({
  head: () => ({
    ...pageHead({
      path: "/links",
      title,
      description,
      robots: "noindex, follow",
    }),
    scripts: [
      {
        type: "application/ld+json",
        children: serializeJsonLd({
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: title,
          description,
          url: canonicalUrl("/links"),
          inLanguage: "pt-BR",
          publisher: { "@id": SITE_ORGANIZATION_ID },
        }),
      },
    ],
  }),
  component: BioLinksPage,
});

function LinkContent({
  icon,
  title,
  subtitle,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
}) {
  return (
    <>
      <span className="bio-link-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="bio-link-copy">
        <span className="bio-link-title">{title}</span>
        <span className="bio-link-subtitle">{subtitle}</span>
      </span>
    </>
  );
}

function BioLinksPage() {
  return (
    <div className="bio-page">
      <div className="bio-backdrop" aria-hidden="true">
        <span />
        <span />
      </div>
      <div className="bio-container">
        <header className="bio-header">
          <Link
            to="/"
            className="bio-brand"
            aria-label="Vitale Mobilidade — início"
          >
            <img
              src="/vitale-logo-464.avif"
              alt="Vitale Mobilidade"
              width={464}
              height={152}
              decoding="async"
            />
          </Link>
          <h1 className="bio-handle">@vitalemobilidade</h1>
        </header>
        <main className="bio-main">
          <nav className="bio-actions" aria-label="Explore a Vitale">
            <Link to="/radar" data-bio-choice="radar" className="bio-link">
              <LinkContent
                icon={<Radar />}
                title="Radar de Preços"
                subtitle="Compare preços e consulte o histórico das bikes"
              />
            </Link>
            <Link to="/quiz" data-bio-choice="quiz" className="bio-link">
              <LinkContent
                icon={<Bike />}
                title="Faça o quiz e descubra a bike ideal"
                subtitle="Encontre a bike que combina com você"
              />
            </Link>
            <Link
              to="/grupodeofertas"
              data-bio-choice="whatsapp"
              className="bio-link"
              reloadDocument
            >
              <LinkContent
                icon={<MessageCircle />}
                title="Grupo de Ofertas no WhatsApp"
                subtitle="Acompanhe as ofertas selecionadas pela Vitale"
              />
            </Link>
            <a
              href={YOUTUBE_CHANNEL}
              data-bio-choice="youtube_video"
              {...externalLinkProps(YOUTUBE_CHANNEL)}
              className="bio-link"
            >
              <LinkContent
                icon={<Play />}
                title="Vídeos completos no YouTube"
                subtitle="Testes, comparativos e bikes na prática"
              />
            </a>
          </nav>
        </main>
        <footer className="bio-footer">
          <Link to="/">Conheça o site da Vitale</Link>
          <span aria-hidden="true">·</span>
          <Link to="/privacidade">Privacidade</Link>
        </footer>
      </div>
    </div>
  );
}
