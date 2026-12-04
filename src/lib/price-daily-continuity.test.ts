import { describe, expect, it } from "vitest";
import {
  addDays,
  continuousDailyMetrics,
  dailyMetrics,
  expandContinuousDaily,
  type DailyPoint,
} from "./price-daily";
import { chartEvidence } from "./radar-chart";
import { lastConfirmedDay } from "./radar-unavailable";

function point(date: string, close: number): DailyPoint {
  return {
    date,
    close,
    low: close,
    high: close,
    verifiedRuns: 3,
    lastVerifiedAt: `${date}T20:00:00Z`,
    changed: false,
    verification: "confirmed_unchanged",
  };
}

const today = "2026-12-04";
const scooter = [
  point("2026-11-04", 6207),
  point("2026-11-12", 6323),
  point("2026-11-19", 6323),
  point("2026-12-03", 6174),
  point(today, 6174),
];

describe("continuidade visual do último preço conhecido", () => {
  it.each([7, 14, 30] as const)(
    "preserva a referência anterior ao recorte de %i dias da Scooter",
    (window) => {
      const before = structuredClone(scooter);
      const view = continuousDailyMetrics(
        { daily: scooter, currentPrice: 6174 },
        window,
        today,
      );
      const facts = dailyMetrics(
        { daily: scooter, currentPrice: 6174 },
        window,
        today,
      );
      expect(view.series).toHaveLength(window);
      expect(view.series[0].date).toBe(addDays(today, -(window - 1)));
      expect(view.series.every((p) => Number.isFinite(p.close))).toBe(true);
      expect(view.series.find((p) => p.date === "2026-12-02")).toMatchObject({
        close: 6323,
        referenceDate: "2026-11-19",
        verification: "missing",
        verifiedRuns: 0,
        changed: false,
        lastVerifiedAt: "2026-11-19T20:00:00Z",
      });
      expect(view.series.slice(-2)).toEqual(scooter.slice(-2));
      expect(view.minPrice).toBe(6174);
      expect(view.maxPrice).toBe(6323);
      expect(view.previousPrice).toBe(6323);
      expect(view.deltaAbs).toBe(-149);
      expect(view.verifiedDays).toBe(facts.verifiedDays);
      expect(view.reconstructedDays).toBe(facts.reconstructedDays);
      expect(view.coverage).toBe(facts.coverage);
      expect(view.classification).toBe("forming");
      expect(lastConfirmedDay(view.series)).toEqual({
        date: today,
        close: 6174,
      });
      expect(scooter).toEqual(before);
      expect(
        facts.series
          .filter((p) => p.verification === "missing")
          .every((p) => Number.isNaN(p.close)),
      ).toBe(true);
    },
  );

  it("não antecipa preço de uma Bike nova aos dias anteriores ao primeiro registro", () => {
    const fresh = [point("2026-12-03", 6174), point(today, 6174)];
    expect(expandContinuousDaily(fresh, 30, today)).toEqual(fresh);
    expect(expandContinuousDaily([], 7, today)).toEqual([]);
    expect(
      expandContinuousDaily([point("2026-12-05", 6000)], 7, today),
    ).toEqual([]);
  });

  it("continua uma janela sem nova observação, sem inventar verificações ou extremos intradiários", () => {
    const anchor = { ...point("2026-11-19", 6323), low: 6000, high: 7000 };
    const view = continuousDailyMetrics(
      { daily: [anchor], currentPrice: 6323 },
      7,
      today,
    );
    expect(view.series).toHaveLength(7);
    expect(
      view.series.every(
        (p) =>
          p.referenceDate === anchor.date &&
          p.close === 6323 &&
          p.low === 6323 &&
          p.high === 6323,
      ),
    ).toBe(true);
    expect(view.verifiedDays).toBe(0);
    expect(view.coverage).toBe(0);
    expect(view.lastVerifiedAt).toBeNull();
    expect(view.minPrice).toBe(6323);
    expect(view.maxPrice).toBe(6323);
    expect(chartEvidence(view.series).domain).toEqual([0, 8500]);
  });

  it("usa a referência mais recente mesmo com entrada desordenada e conserva confiança reconstruída", () => {
    const source = [
      point(today, 6174),
      { ...point("2026-11-19", 6323), verification: "reconstructed" as const },
      point("2026-11-04", 6207),
    ];
    const view = continuousDailyMetrics(
      { daily: source, currentPrice: 6174 },
      14,
      today,
    );
    expect(view.series[0]).toMatchObject({
      close: 6323,
      referenceDate: "2026-11-19",
      verification: "missing",
    });
    expect(view.verifiedDays).toBe(1);
    expect(view.reconstructedDays).toBe(0);
    expect(view.classification).toBe("forming");
  });

  it("mantém a série sem lacunas idêntica e suporta Tudo sem carregar antes do início", () => {
    const stable = [
      point("2026-12-02", 6174),
      point("2026-12-03", 6174),
      point(today, 6174),
    ];
    expect(
      continuousDailyMetrics({ daily: stable, currentPrice: 6174 }, 7, today),
    ).toEqual(dailyMetrics({ daily: stable, currentPrice: 6174 }, 7, today));
    const all = expandContinuousDaily([stable[0], stable[2]], "all", today);
    expect(all.map((p) => p.date)).toEqual(stable.map((p) => p.date));
    expect(all[1]).toMatchObject({
      referenceDate: "2026-12-02",
      close: 6174,
      verification: "missing",
    });
  });

  it("não promove classificação por um segundo preço trazido de fora da janela", () => {
    const daily = [
      point("2026-11-01", 6500),
      ...Array.from({ length: 28 }, (_, i) =>
        point(addDays("2026-11-07", i), 7000),
      ),
    ];
    const facts = dailyMetrics({ daily, currentPrice: 7000 }, 30, today);
    const view = continuousDailyMetrics(
      { daily, currentPrice: 7000 },
      30,
      today,
    );
    expect(facts.coverage).toBeGreaterThan(0.8);
    expect(facts.classification).toBe("forming");
    expect(view.minPrice).toBe(6500);
    expect(view.classification).toBe(facts.classification);
  });
});
