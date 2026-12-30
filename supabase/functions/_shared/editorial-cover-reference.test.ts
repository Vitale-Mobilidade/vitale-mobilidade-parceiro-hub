import { describe, expect, it } from "vitest";
import { catalogCoverParts } from "./editorial-cover-payload";

describe("referências oficiais de catálogo", () => {
  it("aceita a foto PNG de 3,1 MB da D50 Cross sem eliminar sua associação", () => {
    const parts = catalogCoverParts(
      "d50_cross",
      "D50 Cross",
      false,
      new Uint8Array(3_111_838),
      "image/png",
    );
    expect(parts[0].text).toContain('"bikeId":"d50_cross"');
    expect(parts[1].image_url?.url).toMatch(/^data:image\/png;base64,/);
  });

  it("rejeita referências vazias, MIME inválido e mais de 4 MB", () => {
    for (const [bytes, mime] of [
      [new Uint8Array(), "image/png"],
      [new Uint8Array(1), "text/html"],
      [new Uint8Array(4_000_001), "image/png"],
    ] as const) {
      expect(() =>
        catalogCoverParts("d50_cross", "D50 Cross", false, bytes, mime),
      ).toThrow("bike_reference_size");
    }
  });
});
