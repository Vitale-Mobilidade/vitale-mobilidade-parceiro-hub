/* eslint-disable @typescript-eslint/no-explicit-any -- Stateful database test doubles exercise persistence, filters and CAS. */
import { afterEach, expect, it, vi } from "vitest";
import proof from "../../artifacts/newsletter-agent-refined-proof.json";
import { newsletterTestDb } from "@/test/helpers/newsletter-db";
const writer = vi.hoisted(() => vi.fn());
vi.mock("./newsletter-sources.server", () => ({ automaticNewsletter: writer }));
const notify = vi.hoisted(() => vi.fn());
vi.mock("./newsletter-alert.server", async (original) => ({
  ...(await original<typeof import("./newsletter-alert.server")>()),
  notifyNewsletterError: notify,
}));
import { prepareNewsletterDraft } from "./newsletter-preparation.server";
afterEach(() => vi.resetAllMocks());
const now = new Date("2026-10-18T13:00:00Z"),
  day = "2026-10-19";
const simple = { content: proof.content, fingerprint: "safe" },
  agent = {
    content: { ...proof.content, subject: "#4 — Nova edição aprovada" },
    fingerprint: "agent",
  };
const run = (db: any, time = now, window = false) =>
  prepareNewsletterDraft(db, day, 1, "tok", [], 4, window, time);
it("persists a safe edition BEFORE the writer, and keeps it when review rejects", async () => {
  const f = newsletterTestDb();
  writer.mockImplementation(async (...args: any[]) => {
    if (args[5] === "fallback") return simple;
    expect(f.tables.newsletter_drafts[0].fingerprint).toBe("safe");
    args[4]({
      stage: "review",
      attempt: 1,
      approved: false,
      issues: ["opening: fórmula repetida"],
    });
    throw new Error("newsletter_writer_review_failed");
  });
  expect(await run(f.db)).toMatchObject({
    ok: false,
    fallback: true,
    preparationRetry: true,
  });
  expect(f.tables.newsletter_drafts[0].generation_mode).toBe("fallback");
  expect(f.tables.newsletter_preparations[0]).toMatchObject({
    attempts: 1,
    feedback: ["opening: fórmula repetida"],
    next_attempt_at: "2026-10-18T13:30:00.000Z",
  });
  expect(f.writes.some((w) => w.table === "newsletter_settings")).toBe(false);
});
it("persists evidence validation issues when no independent review could run", async () => {
  const f = newsletterTestDb();
  writer.mockImplementation(async (...args: any[]) => {
    if (args[5] === "fallback") return simple;
    args[4]({
      stage: "error",
      attempt: 1,
      code: "newsletter_writer_evidence_invalid",
      issues: ["article-0: evidence inválida; copiar a frase literal da fonte"],
    });
    throw new Error("newsletter_writer_evidence_invalid");
  });
  await run(f.db);
  expect(f.tables.newsletter_preparations[0].feedback).toEqual([
    "article-0: evidence inválida; copiar a frase literal da fonte",
  ]);
  await run(f.db, new Date("2026-10-18T13:31:00Z"));
  expect(writer.mock.calls.at(-1)?.[6].feedback).toEqual([
    "article-0: evidence inválida; copiar a frase literal da fonte",
  ]);
});
it("resumes with persisted reviewer feedback and never pays more than twice across restarts", async () => {
  const f = newsletterTestDb();
  writer.mockImplementation(async (...a: any[]) => {
    if (a[5] === "fallback") return simple;
    throw new Error("newsletter_writer_review_failed");
  });
  await run(f.db);
  expect(writer).toHaveBeenCalledTimes(2);
  await run(f.db, new Date("2026-10-18T13:15:00Z"));
  expect(writer).toHaveBeenCalledTimes(2);
  await run(f.db, new Date("2026-10-18T13:31:00Z"));
  expect(writer).toHaveBeenCalledTimes(3);
  await run(f.db, new Date("2026-10-18T14:31:00Z"));
  expect(writer).toHaveBeenCalledTimes(3);
  expect(f.tables.newsletter_drafts[0].fingerprint).toBe("safe");
});
it("upgrades a safe fallback after review approval with a new revision", async () => {
  const f = newsletterTestDb();
  writer.mockImplementation(async (...a: any[]) =>
    a[5] === "fallback" ? simple : agent,
  );
  expect(await run(f.db)).toEqual({
    ok: true,
    draftPrepared: true,
    fallback: false,
  });
  expect(f.tables.newsletter_drafts[0]).toMatchObject({
    generation_mode: "agent",
    fingerprint: "agent",
    revision: 2,
  });
});
it("never pays in the sending window and never overwrites a human edit", async () => {
  const f = newsletterTestDb();
  writer.mockResolvedValue(simple);
  await run(f.db, now, true);
  expect(writer).toHaveBeenCalledTimes(1);
  expect(writer.mock.calls[0][5]).toBe("fallback");
  f.tables.newsletter_drafts[0].edited_by = "admin";
  writer.mockClear();
  await run(f.db);
  expect(writer).not.toHaveBeenCalled();
});
it("keeps retry state after lease loss without losing the already saved safe edition", async () => {
  const f = newsletterTestDb();
  let renew = 0;
  f.db.rpc = async () => ({ data: ++renew === 1, error: null });
  writer.mockImplementation(async (...a: any[]) =>
    a[5] === "fallback" ? simple : agent,
  );
  await expect(run(f.db)).rejects.toThrow("newsletter_lease_expired");
  expect(f.tables.newsletter_drafts[0].fingerprint).toBe("safe");
  expect(f.tables.newsletter_preparations[0].attempts).toBe(1);
});
it("source outages retry without any model and never create fake content", async () => {
  const f = newsletterTestDb({
    newsletter_preparations: [
      { edition_day: day, attempts: 3, next_attempt_at: null },
    ],
  });
  writer.mockRejectedValue(new Error("newsletter_sources_unavailable"));
  expect(await run(f.db)).toMatchObject({ ok: false, preparationRetry: true });
  expect(f.tables.newsletter_drafts).toHaveLength(0);
  expect(writer.mock.calls[0][5]).toBe("fallback");
});

it("recovers after source outages without charging editorial budget before the first draft existed", async () => {
  const f = newsletterTestDb({
    newsletter_preparations: [
      {
        edition_day: day,
        attempts: 3,
        next_attempt_at: null,
        last_error: "newsletter_sources_unavailable",
      },
    ],
  });
  writer.mockImplementation(async (...a: any[]) =>
    a[5] === "fallback" ? simple : agent,
  );
  expect(await run(f.db)).toMatchObject({ ok: true, fallback: false });
  expect(writer).toHaveBeenCalledTimes(2);
  expect(
    f.tables.editorial_audit_logs.find(
      (r: any) => r.action === "newsletter_preparation_attempt",
    ).detail.legacyAttempts,
  ).toBe(0);
});

it("does not let an earlier cooldown block deterministic recovery at the end of the sending window", async () => {
  const f = newsletterTestDb({
    newsletter_preparations: [
      {
        edition_day: day,
        attempts: 3,
        next_attempt_at: "2026-10-19T11:55:00Z",
      },
    ],
  });
  writer.mockResolvedValue(simple);
  expect(await run(f.db, new Date("2026-10-19T11:25:00Z"), true)).toMatchObject(
    { ok: false, fallback: true },
  );
  expect(writer).toHaveBeenCalledTimes(1);
  expect(writer.mock.calls[0][5]).toBe("fallback");
});

it("recovers a first-call 402 on the next day without spending the editorial retry budget", async () => {
  const f = newsletterTestDb();
  writer.mockImplementation(async (...args: any[]) => {
    if (args[5] === "fallback") return simple;
    args[4]({
      stage: "error",
      attempt: 0,
      code: "newsletter_writer_budget_limit",
      gateway: { status: 402, providerCode: "limit" },
    });
    throw new Error("newsletter_writer_budget_limit");
  });
  expect(await run(f.db)).toMatchObject({ preparationRetry: true });
  expect(f.tables.newsletter_preparations[0].next_attempt_at).toBe(
    "2026-10-18T17:00:00.000Z",
  );
  expect(
    f.tables.editorial_audit_logs.find(
      (r: any) => r.action === "newsletter_preparation_attempt",
    ).detail,
  ).toMatchObject({ outcome: "gateway_rejected", gateway: { status: 402 } });
  await run(f.db, new Date("2026-10-18T14:00:00Z"));
  expect(writer).toHaveBeenCalledTimes(2);
  for (const time of [
    "2026-10-18T17:00:00Z",
    "2026-10-18T21:00:00Z",
    "2026-10-19T01:00:00Z",
  ])
    await run(f.db, new Date(time));
  writer.mockImplementation(async () => agent);
  expect(await run(f.db, new Date("2026-10-19T05:00:00Z"))).toMatchObject({
    ok: true,
    fallback: false,
  });
  expect(f.tables.newsletter_drafts[0].generation_mode).toBe("agent");
  expect(f.tables.newsletter_preparations[0].last_error).toBeNull();
});

it("caps confirmed gateway denials across restarts and never approves the fallback", async () => {
  const f = newsletterTestDb();
  writer.mockImplementation(async (...args: any[]) => {
    if (args[5] === "fallback") return simple;
    args[4]({
      stage: "error",
      attempt: 0,
      code: "newsletter_writer_rate_limited",
      gateway: { status: 429, retryAfter: "3600" },
    });
    throw new Error("newsletter_writer_rate_limited");
  });
  for (let hour = 0; hour < 8; hour++)
    await run(f.db, new Date(now.getTime() + hour * 3_600_000));
  expect(writer).toHaveBeenCalledTimes(7); // one free fallback + six denied requests
  expect(f.tables.newsletter_preparations[0].next_attempt_at).toBeNull();
  expect(f.tables.newsletter_drafts[0].generation_mode).toBe("fallback");
  expect(f.tables.newsletter_drafts[0].approved_revision).toBeUndefined();
});

it("charges 402 after a produced draft and crashes against the normal two-attempt budget", async () => {
  const f = newsletterTestDb();
  writer.mockImplementation(async (...args: any[]) => {
    if (args[5] === "fallback") return simple;
    args[4]({ stage: "draft", attempt: 0 });
    args[4]({
      stage: "error",
      attempt: 0,
      code: "newsletter_writer_budget_limit",
      gateway: { status: 402 },
    });
    throw new Error("newsletter_writer_budget_limit");
  });
  await run(f.db);
  await run(f.db, new Date(now.getTime() + 31 * 60_000));
  await run(f.db, new Date(now.getTime() + 62 * 60_000));
  expect(writer).toHaveBeenCalledTimes(3);
  expect(
    f.tables.editorial_audit_logs
      .filter((r: any) => r.action === "newsletter_preparation_attempt")
      .map((r: any) => r.detail.outcome),
  ).toEqual(["failed", "failed"]);
});

it("fails closed when the durable attempt cannot be recorded before generation", async () => {
  const f = newsletterTestDb();
  writer.mockResolvedValue(simple);
  f.failNext("editorial_audit_logs", "insert");
  await expect(run(f.db)).rejects.toThrow("newsletter_database_failed");
  expect(writer).toHaveBeenCalledTimes(1);
  expect(writer.mock.calls[0][5]).toBe("fallback");
});

it("charges an invalid initial output even when its internal repair receives 402 before any draft event", async () => {
  const f = newsletterTestDb();
  writer.mockImplementation(async (...args: any[]) => {
    if (args[5] === "fallback") return simple;
    args[4]({
      stage: "error",
      attempt: 0,
      code: "newsletter_writer_invalid_output",
    });
    args[4]({
      stage: "error",
      attempt: 1,
      code: "newsletter_writer_budget_limit",
      gateway: { status: 402 },
    });
    throw new Error("newsletter_writer_budget_limit");
  });
  await run(f.db);
  await run(f.db, new Date(now.getTime() + 31 * 60_000));
  await run(f.db, new Date(now.getTime() + 62 * 60_000));
  expect(writer).toHaveBeenCalledTimes(3);
  const runs = f.tables.editorial_audit_logs.filter(
    (r: any) => r.action === "newsletter_preparation_attempt",
  );
  expect(runs.map((r: any) => r.detail.outcome)).toEqual(["failed", "failed"]);
  expect(runs.every((r: any) => r.detail.errorAttempt === 1)).toBe(true);
});

it("charges an interrupted start and leaves edited or approved drafts untouched", async () => {
  const f = newsletterTestDb({
    newsletter_drafts: [
      {
        id: "draft",
        edition_day: day,
        revision: 1,
        generation_mode: "fallback",
        edited_by: null,
      },
    ],
    newsletter_preparations: [{ edition_day: day, attempts: 1 }],
    editorial_audit_logs: [
      {
        id: 1,
        action: "newsletter_preparation_attempt",
        entity_type: "newsletter",
        entity_id: day,
        detail: { legacyAttempts: 1, outcome: "started" },
      },
    ],
  });
  expect(await run(f.db)).toMatchObject({
    ok: false,
    error: "newsletter_editorial_approval_required",
  });
  expect(writer).not.toHaveBeenCalled();
});

it("persists the rejected checkpoint and supplies it to the next bounded run", async () => {
  const f = newsletterTestDb();
  const rejected = { subject: "Candidato rejeitado", sections: [] };
  const issues = ["video-1: desenvolver outro ângulo sustentado"];
  let paid = 0;
  writer.mockImplementation(async (...args: any[]) => {
    if (args[5] === "fallback") return simple;
    if (++paid === 1) {
      args[4]({
        stage: "draft",
        attempt: 1,
        draft: rejected,
        sourceFingerprint: "same-sources",
      });
      args[4]({ stage: "review", attempt: 1, approved: false, issues });
      throw new Error("newsletter_writer_review_failed");
    }
    expect(args[6].checkpoint).toEqual({
      draft: rejected,
      sourceFingerprint: "same-sources",
      issues,
    });
    return agent;
  });
  await run(f.db);
  expect(await run(f.db, new Date(now.getTime() + 31 * 60_000))).toMatchObject({
    ok: true,
    fallback: false,
  });
  expect(paid).toBe(2);
});

it("does not escalate a recoverable editorial rejection, then recovers without an alert", async () => {
  const f = newsletterTestDb();
  writer.mockImplementation(async (...args: any[]) => {
    if (args[5] === "fallback") return simple;
    throw new Error("newsletter_writer_review_failed");
  });
  await run(f.db);
  expect(notify).not.toHaveBeenCalled();
  expect(f.tables.newsletter_preparations[0].last_error).toBe(
    "newsletter_writer_review_failed",
  );
  writer.mockResolvedValue(agent);
  await run(f.db, new Date(now.getTime() + 31 * 60_000));
  expect(notify).not.toHaveBeenCalled();
  expect(f.tables.newsletter_preparations[0].last_error).toBeNull();
  expect(f.tables.newsletter_drafts[0].generation_mode).toBe("agent");
});

it("escalates the final editorial rejection and does not approve contingency", async () => {
  const f = newsletterTestDb();
  writer.mockImplementation(async (...args: any[]) => {
    if (args[5] === "fallback") return simple;
    throw new Error("newsletter_writer_review_failed");
  });
  await run(f.db);
  await run(f.db, new Date(now.getTime() + 31 * 60_000));
  expect(notify).toHaveBeenCalledExactlyOnceWith(
    f.db,
    day,
    "newsletter_writer_review_failed",
  );
  expect(f.tables.newsletter_preparations[0].next_attempt_at).toBeNull();
  expect(f.tables.newsletter_drafts[0].generation_mode).toBe("fallback");
});

it.each([
  "newsletter_writer_budget_limit",
  "newsletter_writer_rate_limited",
  "newsletter_sources_unavailable",
])(
  "keeps immediate operational alerts for %s while a retry remains",
  async (code) => {
    const f = newsletterTestDb();
    writer.mockRejectedValue(new Error(code));
    expect(await run(f.db)).toMatchObject({ preparationRetry: true });
    expect(notify).toHaveBeenCalledExactlyOnceWith(f.db, day, code);
  },
);

it("still escalates contingency when the sending window prevents another attempt", async () => {
  const f = newsletterTestDb();
  writer.mockResolvedValue(simple);
  await run(f.db, now, true);
  expect(notify).toHaveBeenCalledExactlyOnceWith(
    f.db,
    day,
    "newsletter_editorial_approval_required",
  );
});
