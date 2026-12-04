import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { continuousDailyMetrics, type DailyPoint } from "@/lib/price-daily";
import { PriceIntelPanel } from "./PriceIntelPanel";

vi.mock("./DailyPriceChart", () => ({
  DailyPriceChart: () => <div>Gráfico</div>,
}));

const day = (date: string, close: number): DailyPoint => ({
  date,
  close,
  low: close,
  high: close,
  verification: "confirmed_unchanged",
  verifiedRuns: 1,
  lastVerifiedAt: `${date}T20:00:00Z`,
  changed: false,
});

describe("régua nas janelas contínuas", () => {
  it.each([7, 14, 30] as const)(
    "mostra referência e preço atual na janela de %i dias",
    (window) => {
      const metrics = continuousDailyMetrics(
        {
          daily: [
            day("2026-11-19", 6323),
            day("2026-12-03", 6174),
            day("2026-12-04", 6174),
          ],
          currentPrice: 6174,
        },
        window,
        "2026-12-04",
      );
      const html = renderToStaticMarkup(
        <PriceIntelPanel
          currentPrice={6174}
          metrics={metrics}
          window={window}
          onWindowChange={() => {}}
        />,
      );
      expect(html).toContain("Menor registrado");
      expect(html).toContain("Maior registrado");
      expect(html).toContain("6.323");
      expect(html).toContain("6.174");
      expect(html).toContain("último preço conhecido");
      expect(html).not.toContain("registros suficientes");
    },
  );

  it("mantém régua com valores quando só existe um preço estável", () => {
    const metrics = continuousDailyMetrics(
      {
        daily: [day("2026-12-03", 6174), day("2026-12-04", 6174)],
        currentPrice: 6174,
      },
      7,
      "2026-12-04",
    );
    const html = renderToStaticMarkup(
      <PriceIntelPanel
        currentPrice={6174}
        metrics={metrics}
        window={7}
        onWindowChange={() => {}}
      />,
    );
    expect(html).toContain("Menor registrado");
    expect(html).toContain("Maior registrado");
    expect(html).not.toContain("registros suficientes");
    expect(html).not.toContain("bg-rose-400");
    expect(html).not.toContain("último preço conhecido");
  });
});
