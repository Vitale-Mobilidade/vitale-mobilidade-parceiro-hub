/* eslint-disable @typescript-eslint/no-explicit-any -- Stateful database test doubles exercise persistence, filters and CAS. */
import { afterEach, expect, it, vi } from "vitest";
import proof from "../../artifacts/newsletter-agent-refined-proof.json";
import { newsletterTestDb } from "@/test/helpers/newsletter-db";
const mock = vi.hoisted(() => ({
  createClient: vi.fn(),
  writer: vi.fn(),
  validate: vi.fn(),
  call: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient: mock.createClient }));
vi.mock("./newsletter-sources.server", () => ({
  automaticNewsletter: mock.writer,
  validateScheduledNewsletter: mock.validate,
  recoverNewsletterAvailability: async (content: unknown) => ({
    content,
    changed: false,
  }),
}));
vi.mock("./resend-newsletter.server", () => ({
  ResendNewsletter: class {
    verifySender = mock.call;
  },
  ResendFault: class extends Error {},
}));
import { newsletterTick } from "./newsletter-service.server";
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});
async function run(
  clock: string,
  draft: any = null,
  mode?: string,
  seed: Record<string, any[]> = {},
) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(clock));
  vi.stubEnv("SUPABASE_URL", "https://synthetic.invalid");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "mock");
  vi.stubEnv("RESEND_API_KEY", "mock");
  const f = newsletterTestDb({
    newsletter_settings: [
      { singleton: true, enabled: true, from_email: "mock@example.com" },
    ],
    newsletter_drafts: draft ? [{ edition_day: "2026-10-19", ...draft }] : [],
    ...seed,
  });
  f.db.rpc = vi.fn(async (name: string) => ({
    data:
      name === "newsletter_acquire"
        ? "token"
        : name === "newsletter_next_edition_number"
          ? 4
          : true,
    error: null,
  }));
  mock.createClient.mockReturnValue(f.db);
  const response = await newsletterTick(
    new Request("https://synthetic.invalid", {
      method: "POST",
      headers: {
        "x-worker-signature": "mock",
        "x-worker-issued-at": "mock",
        ...(mode ? { "x-newsletter-mode": mode } : {}),
      },
    }),
  );
  return { ...f, response, rpc: f.db.rpc };
}
it("does not overwrite an approved dated draft or call the model", async () => {
  const { response } = await run("2026-10-18T13:00:00Z", {
    id: "draft",
    generation_mode: "agent",
  });
  expect(await response.json()).toEqual({ ok: true, draftPrepared: false });
  expect(mock.writer).not.toHaveBeenCalled();
  expect(mock.call).not.toHaveBeenCalled();
});
it("forms campaigns from the correct edited draft without generation", async () => {
  const { response, rpc } = await run("2026-10-19T09:35:00Z", {
    content: proof.content,
    fingerprint: "sources",
  });
  expect(response.status).toBe(200);
  expect(rpc).toHaveBeenCalledWith(
    "newsletter_form_campaign",
    expect.objectContaining({ p_day: "2026-10-19", p_fingerprint: "sources" }),
  );
  expect(mock.writer).not.toHaveBeenCalled();
});
it("recovers a missing draft deterministically during the sending window without sending that tick", async () => {
  mock.writer.mockResolvedValue({
    content: proof.content,
    fingerprint: "safe",
  });
  const { response, rpc } = await run("2026-10-19T09:35:00Z");
  expect(await response.json()).toEqual({
    ok: false,
    draftPrepared: true,
    fallback: true,
    error: "newsletter_editorial_approval_required",
  });
  expect(mock.writer.mock.calls[0][5]).toBe("fallback");
  expect(
    rpc.mock.calls.some((c: any) => c[0] === "newsletter_form_campaign"),
  ).toBe(false);
});
it("persists safety before the editorial upgrade and needs no provider for D-1", async () => {
  mock.writer.mockResolvedValue({
    content: proof.content,
    fingerprint: "sources",
  });
  const { response, tables, rpc } = await run("2026-10-18T13:00:00Z");
  expect(await response.json()).toEqual({
    ok: true,
    draftPrepared: true,
    fallback: false,
  });
  expect(tables.newsletter_drafts[0]).toMatchObject({
    edition_day: "2026-10-19",
    revision: 2,
    generation_mode: "agent",
  });
  expect(mock.writer).toHaveBeenCalledTimes(2);
  expect(mock.call).not.toHaveBeenCalled();
  expect(
    rpc.mock.calls.some((c: any) => c[0] === "newsletter_form_campaign"),
  ).toBe(false);
});
it("keeps operational fallback recovery free of model calls", async () => {
  mock.writer.mockResolvedValue({
    content: proof.content,
    fingerprint: "sources",
  });
  const { response } = await run(
    "2026-10-18T13:00:00Z",
    null,
    "prepare-fallback",
  );
  expect(await response.json()).toEqual({
    ok: false,
    draftPrepared: true,
    fallback: true,
    error: "newsletter_editorial_approval_required",
  });
  expect(mock.writer).toHaveBeenCalledTimes(1);
  expect(mock.writer.mock.calls[0][5]).toBe("fallback");
});
it("blocks an invalid scheduled draft without generating or forming a fallback campaign", async () => {
  mock.validate.mockRejectedValueOnce(
    new Error("newsletter_offer_unavailable"),
  );
  const { response, rpc, tables } = await run("2026-10-19T09:35:00Z", {
    content: proof.content,
    fingerprint: "old",
    generation_mode: "agent",
  });
  expect(await response.json()).toEqual({
    ok: false,
    error: "newsletter_offer_unavailable",
  });
  expect(mock.writer).not.toHaveBeenCalled();
  expect(tables.newsletter_drafts[0].fingerprint).toBe("old");
  expect(
    rpc.mock.calls.some((c: any) => c[0] === "newsletter_form_campaign"),
  ).toBe(false);
});
it("blocks a persisted fallback even when its copy has no recognizable placeholder", async () => {
  const { response, rpc } = await run("2026-10-19T09:35:00Z", {
    content: proof.content,
    fingerprint: "safe",
    generation_mode: "fallback",
  });
  expect(await response.json()).toEqual({
    ok: false,
    error: "newsletter_editorial_approval_required",
  });
  expect(mock.writer).not.toHaveBeenCalled();
  expect(
    rpc.mock.calls.some((c: any) => c[0] === "newsletter_form_campaign"),
  ).toBe(false);
});
it("keeps generation recovery retryable when source service is down instead of globally pausing delivery", async () => {
  mock.validate.mockRejectedValueOnce(
    new Error("newsletter_sources_unavailable"),
  );
  mock.writer.mockRejectedValueOnce(
    new Error("newsletter_sources_unavailable"),
  );
  const { response, tables, rpc } = await run("2026-10-19T09:35:00Z", {
    content: proof.content,
    fingerprint: "old",
  });
  expect(response.status).toBe(503);
  expect(tables.newsletter_settings[0].enabled).toBe(true);
  expect(
    rpc.mock.calls.some((c: any) => c[0] === "newsletter_form_campaign"),
  ).toBe(false);
});

it("recovers a malformed scheduled fingerprint without globally disabling automation", async () => {
  mock.writer.mockResolvedValue({
    content: proof.content,
    fingerprint: "safe",
  });
  const { response, tables, rpc } = await run("2026-10-19T09:35:00Z", {
    content: proof.content,
    fingerprint: "",
  });
  expect(await response.json()).toEqual({
    ok: false,
    error: "newsletter_scheduled_draft_invalid",
  });
  expect(mock.writer).not.toHaveBeenCalled();
  expect(tables.newsletter_settings[0].enabled).toBe(true);
  expect(
    rpc.mock.calls.some((c: any) => c[0] === "newsletter_form_campaign"),
  ).toBe(false);
});

it("does not call Resend or generate anything on an idle tick", async () => {
  const { response } = await run("2026-12-21T15:00:00Z");
  expect(await response.json()).toEqual({ ok: true, due: false });
  expect(mock.call).not.toHaveBeenCalled();
  expect(mock.writer).not.toHaveBeenCalled();
});

it("does not call Resend for an edition already sent, even inside its sending window", async () => {
  const { response, rpc } = await run("2026-10-19T09:35:00Z", null, undefined, {
    newsletter_campaigns: [
      {
        id: "already-sent",
        edition_day: "2026-10-19",
        segment: "general",
        status: "sent",
      },
    ],
  });
  expect(await response.json()).toEqual({ ok: true, prepared: false });
  expect(mock.call).not.toHaveBeenCalled();
  expect(
    rpc.mock.calls.some((c: any[]) => c[0] === "newsletter_form_campaign"),
  ).toBe(false);
});

it("preserves an already approved 18/12 draft without invoking recovery", async () => {
  const original = {
    id: "preserved",
    edition_day: "2026-12-18",
    revision: 1,
    approved_revision: 1,
    generation_mode: "fallback",
    content: proof.content,
    fingerprint: "unchanged",
    schedule_hold: false,
  };
  const { response, tables } = await run(
    "2026-12-18T09:35:00Z",
    null,
    undefined,
    { newsletter_drafts: [original] },
  );
  expect(await response.json()).toEqual({ ok: true, prepared: true });
  expect(tables.newsletter_drafts[0]).toEqual(original);
  expect(mock.writer).not.toHaveBeenCalled();
  expect(mock.call).not.toHaveBeenCalled();
});
