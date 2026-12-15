import React from "react";
import { PassThrough } from "node:stream";
import { renderToPipeableStream } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { HomeCard } from "@/lib/home-cards.functions";

const state = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  useLoaderData: () => state.data,
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock("@/components/site/site-ui", () => ({
  SiteHeader: () => <header>Navegação</header>,
  SiteFooter: () => <footer>Rodapé</footer>,
  BikeMedia: ({ name }: { name: string }) => <span>{name}</span>,
  SectionHeading: ({ title }: { title: string }) => <h2>{title}</h2>,
}));
import HomeB2C from "./HomeB2C";

function deferred<T>() {
  let resolve!: (data: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

async function renderHome() {
  let html = "";
  let shell!: () => void;
  let done!: () => void;
  const ready = new Promise<void>((r) => {
    shell = r;
  });
  const complete = new Promise<void>((r) => {
    done = r;
  });
  const output = new PassThrough();
  output.on("data", (chunk) => {
    html += chunk.toString();
  });
  output.on("end", done);
  const stream = renderToPipeableStream(<HomeB2C />, {
    onShellReady() {
      stream.pipe(output);
      shell();
    },
    onError(error) {
      throw error;
    },
  });
  await ready;
  return { html: () => html, complete, abort: stream.abort };
}

describe("Home com SSR progressivo", () => {
  it("entrega hero/atalhos antes do banco e transmite artigos sem esperar as bikes", async () => {
    const cards = deferred<{
      ok: true;
      cards: HomeCard[];
      search: unknown[];
    }>();
    const articles = deferred<unknown[]>();
    const classifieds = deferred<{
      ok: boolean;
      items: unknown[];
      total: number;
    }>();
    state.data = {
      cards: cards.promise,
      articles: articles.promise,
      classifieds: classifieds.promise,
    };
    const result = await renderHome();
    try {
      expect(result.html()).toContain("Encontre a bike elétrica");
      expect(result.html()).toContain('href="/quiz"');
      expect(result.html()).toContain('href="/radar"');
      expect(result.html()).toContain("Carregando bikes monitoradas");
      expect(result.html()).not.toContain("Bike confirmada no servidor");
      articles.resolve([
        {
          id: "article",
          slug: "artigo-confirmado",
          title: "Artigo confirmado no servidor",
          summary: "Teste",
          publishedAt: null,
          ogImageUrl: null,
        },
      ]);
      await new Promise((resolve) => setImmediate(resolve));
      expect(result.html()).toContain("Artigo confirmado no servidor");
      expect(result.html()).not.toContain("Bike confirmada no servidor");
      cards.resolve({
        ok: true,
        cards: [
          {
            id: "v9_max",
            name: "Bike confirmada no servidor",
            currentPrice: 6000,
            image: null,
          },
        ],
        search: [{}],
      });
      classifieds.resolve({ ok: true, items: [], total: 0 });
      await result.complete;
      expect(result.html()).toContain("Bike confirmada no servidor");
      expect(result.html()).toContain("6.000");
    } finally {
      result.abort();
    }
  });

  it("conclui o HTML sem inventar preços quando leitores estão indisponíveis", async () => {
    state.data = {
      cards: Promise.resolve({ ok: false }),
      articles: Promise.resolve(null),
      classifieds: Promise.resolve({ ok: false, items: [], total: 0 }),
    };
    const result = await renderHome();
    try {
      await result.complete;
      expect(result.html()).toContain("Encontre a bike elétrica");
      expect(result.html()).toContain('href="/radar"');
      expect(result.html()).not.toContain("R$");
    } finally {
      result.abort();
    }
  });
});
