import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as elementContract from "../../supabase/functions/_shared/heatmap-elements";
import * as heatmapContract from "../../supabase/functions/_shared/heatmap";
import * as journeyContract from "../../supabase/functions/_shared/links-journey";
import * as contract from "../../supabase/functions/_shared/site-analytics";

function harness(enabled = true, rpcError = false, heatmapEnabled = false, journeyEnabled = false) {
  let handler: (request: Request) => Promise<Response> = async () =>
    new Response(null, { status: 500 });
  const rpc = vi
    .fn()
    .mockResolvedValue({ error: rpcError ? { code: "db_error" } : null });
  const compiled = ts.transpileModule(
    readFileSync(
      new URL(
        "../../supabase/functions/site-analytics/index.ts",
        import.meta.url,
      ),
      "utf8",
    ),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  runInNewContext(compiled, {
    exports: {},
    require: (name: string) =>
      name.startsWith("https:") ? { createClient: () => ({ rpc }) } : name.includes("links-journey") ? journeyContract : name.includes("heatmap-elements")
          ? elementContract
          : name.includes("heatmap") ? heatmapContract : contract,
    Deno: {
      env: {
        get: (name: string) =>
          name === "LINKS_JOURNEY_ENABLED" ? String(journeyEnabled) : name === "SITE_ANALYTICS_ENABLED" ? String(enabled) : name === "HEATMAP_ENABLED" ? String(heatmapEnabled) : "server-only",
      },
      serve: (next: typeof handler) => {
        handler = next;
      },
    },
    Request,
    Response,
    JSON,
    Date,
    Map,
    Set,
    crypto,
    TextEncoder,
    Uint8Array,
  });
  return { handler, rpc };
}

function post(body: unknown, origin = "https://vitalemobilidade.com") {
  return new Request("https://collector.test", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("site analytics collector", () => {
  it("é no-op quando o kill switch servidor está desligado", async () => {
    const h = harness(false);
    expect(
      (await h.handler(post({ event: "page_view", sourcePath: "/" }))).status,
    ).toBe(204);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("mapeia somente o evento validado para a RPC fixa", async () => {
    const h = harness();
    const response = await h.handler(
      post({
        event: "bike_click",
        sourcePath: "/conteudos/guia",
        targetPath: "/radar/v8_ultra",
        bikeId: "v8_ultra",
      }),
    );
    expect(response.status).toBe(204);
    expect(h.rpc).toHaveBeenCalledWith("record_site_analytics", {
      p_event_name: "bike_click",
      p_source_path: "/conteudos/guia",
      p_target_path: "/radar/v8_ultra",
      p_bike_id: "v8_ultra",
      p_position: "",
    });
  });

  it("grava a origem e a etapa do Grupo de Ofertas na contagem agregada", async () => {
    const { handler, rpc } = harness();
    const sourcePath = "/entrenogrupodeofertas";
    const hit = { event: "offers_cta_click", sourcePath, origin: "meta" };
    expect((await handler(post(hit))).status).toBe(204);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("record_offers_group_funnel", {
      p_event_name: "offers_cta_click",
      p_surface: "",
      p_bike_id: "",
      p_origin: "meta",
    });
    expect((await handler(post({ ...hit, email: "private@example.com" }))).status).toBe(400);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("rejeita origem externa, método e campo pessoal extra", async () => {
    const h = harness();
    expect(
      (
        await h.handler(
          post({ event: "page_view", sourcePath: "/" }, "https://evil.test"),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await h.handler(
          new Request("https://collector.test", { method: "GET" }),
        )
      ).status,
    ).toBe(405);
    expect(
      (
        await h.handler(
          post({
            event: "page_view",
            sourcePath: "/",
            email: "private@example.com",
          }),
        )
      ).status,
    ).toBe(400);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("rejeita mídia, JSON inválido e corpo acima de 512 bytes", async () => {
    const h = harness();
    const plain = new Request("https://collector.test", {
      method: "POST",
      headers: {
        Origin: "https://vitalemobilidade.com",
        "Content-Type": "text/plain",
      },
      body: "x",
    });
    expect((await h.handler(plain)).status).toBe(415);
    const invalid = new Request("https://collector.test", {
      method: "POST",
      headers: {
        Origin: "https://vitalemobilidade.com",
        "Content-Type": "application/json",
      },
      body: "{",
    });
    expect((await h.handler(invalid)).status).toBe(400);
    const declaredOversize = new Request("https://collector.test", {
      method: "POST",
      headers: {
        Origin: "https://vitalemobilidade.com",
        "Content-Type": "application/json",
        "Content-Length": "513",
      },
      body: "{}",
    });
    expect((await h.handler(declaredOversize)).status).toBe(413);
    expect(
      (
        await h.handler(
          post({ event: "page_view", sourcePath: `/${"a".repeat(600)}` }),
        )
      ).status,
    ).toBe(413);
    expect(h.rpc).not.toHaveBeenCalled();
  });

  it("limita abuso por chave HMAC efêmera e converte falha da RPC em 503", async () => {
    const limited = harness();
    for (let index = 0; index < 60; index += 1) {
      expect(
        (await limited.handler(post({ event: "page_view", sourcePath: "/" })))
          .status,
      ).toBe(204);
    }
    expect(
      (await limited.handler(post({ event: "page_view", sourcePath: "/" })))
        .status,
    ).toBe(429);
    const failed = harness(true, true);
    expect(
      (await failed.handler(post({ event: "page_view", sourcePath: "/" })))
        .status,
    ).toBe(503);
  });
});


describe("heatmap collection gate", () => {
 const batch = {event:"heatmap",path:"/radar",screen:"mobile",layout:heatmapContract.HEATMAP_LAYOUT,bins:[{kind:"view",x:0,y:0,action:"other",count:1}]};
 it("does not write when the independent flag is off",async()=>{
  const h=harness();expect((await h.handler(post(batch))).status).toBe(204);expect(h.rpc).not.toHaveBeenCalled();
 });
 it("writes only strict aggregates to a fixed RPC",async()=>{
  const h=harness(true,false,true);expect((await h.handler(post(batch))).status).toBe(204);
  expect(h.rpc).toHaveBeenCalledWith("record_heatmap_batch",{p_path:"/radar",p_screen:"mobile",p_layout:heatmapContract.HEATMAP_LAYOUT,p_bins:batch.bins});
  expect((await h.handler(post({...batch,email:"secret"}))).status).toBe(400);
  expect((await h.handler(post(batch,"https://attacker.test"))).status).toBe(403);
 });
});


describe("element heatmap endpoint",()=>{
 const batch={event:"heatmap_elements",path:"/radar",screen:"mobile",viewport:390,layout:elementContract.ELEMENT_LAYOUT,bins:[{kind:"click",target:"h:1234abcd:0",x:25,y:50,count:1}]};
 it("keeps v2 disabled behind the existing server flag",async()=>{const h=harness();expect((await h.handler(post(batch))).status).toBe(204);expect(h.rpc).not.toHaveBeenCalled();});
 it("sends exact validated element aggregates to the new private RPC",async()=>{const h=harness(true,false,true);expect((await h.handler(post(batch))).status).toBe(204);expect(h.rpc).toHaveBeenCalledWith("record_heatmap_elements",{p_path:"/radar",p_screen:"mobile",p_viewport:390,p_layout:elementContract.ELEMENT_LAYOUT,p_bins:batch.bins});expect((await h.handler(post({...batch,html:"private"}))).status).toBe(400);});
});

describe("links journey collector", () => {
  const hit = { event: "links_journey", session: "12345678-1234-4123-8123-123456789abc", sequence: 0, stage: "landing", path: "/links", choice: "", bikeId: "" };
  it("is disabled by default and uses only its dedicated RPC when enabled", async () => {
    const off = harness();
    expect((await off.handler(post(hit))).status).toBe(204);
    expect(off.rpc).not.toHaveBeenCalled();
    const on = harness(true,false,false,true);
    expect((await on.handler(post(hit))).status).toBe(204);
    expect(on.rpc).toHaveBeenCalledExactlyOnceWith("record_links_journey", { p_session:hit.session,p_sequence:0,p_stage:"landing",p_path:"/links",p_choice:"",p_bike_id:"" });
  });
  it("records only the validated source of the landing", async () => {
    const h = harness(true, false, false, true);
    expect((await h.handler(post({ ...hit, source: "tiktok" }))).status).toBe(204);
    expect(h.rpc).toHaveBeenCalledExactlyOnceWith(
      "record_links_journey",
      expect.objectContaining({ p_source: "tiktok" }),
    );
    expect((await h.handler(post({ ...hit, source: "https://www.tiktok.com/" }))).status).toBe(400);
    expect(h.rpc).toHaveBeenCalledTimes(1);
  });
  it("rejects PII, arbitrary destinations and external origins", async () => {
    const h = harness(true,false,false,true);
    expect((await h.handler(post({...hit,email:"private@example.com"}))).status).toBe(400);
    expect((await h.handler(post({...hit,path:"/admin"}))).status).toBe(400);
    expect((await h.handler(post(hit,"https://outside.test"))).status).toBe(403);
    expect(h.rpc).not.toHaveBeenCalled();
  });
});

it("encaminha cliques Wosi para agregação separada sem contaminar Bikes/Growth", async () => {
  const h = harness();
  const hit = { event: "banner_click", campaign: "wosi", sourcePath: "/", surface: "site" };
  expect((await h.handler(post(hit))).status).toBe(204);
  expect(h.rpc).toHaveBeenCalledExactlyOnceWith("record_wosi_campaign_click", { p_source_path: "/", p_surface: "site" });
  expect((await h.handler(post({ ...hit, contact: "private" }))).status).toBe(400);
  expect(h.rpc).toHaveBeenCalledTimes(1);
});
