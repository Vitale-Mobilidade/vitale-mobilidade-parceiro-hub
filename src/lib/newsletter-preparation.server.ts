import {
  isNewsletterEditorialError,
  notifyNewsletterError,
} from "./newsletter-alert.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  validateScheduledNewsletter,
  automaticNewsletter,
} from "./newsletter-sources.server";
import { newsletterSourceDigestEnabled } from "./newsletter-source-digest";
import { newsletterDraftContentSchema } from "./newsletter-drafts";
import type { NewsletterContent } from "./newsletter";
import type {
  NewsletterGatewayDiagnostic,
  NewsletterEditorialDirection,
} from "./newsletter-writer.server";
async function required<T>(
  operation: PromiseLike<{ data: T; error: unknown }>,
) {
  const result = await operation;
  if (result.error) throw new Error("newsletter_database_failed");
  return result.data;
}
/** Bounded writing, followed by an independently validated source-only edition. */
export async function prepareNewsletterDraft(
  db: SupabaseClient,
  day: string,
  weekday: number,
  token: string,
  history: { created_at: string; payload: { content: NewsletterContent } }[],
  number: number,
  sendingWindow: boolean,
  now = new Date(),
  forceFallback = false,
) {
  const digestAllowed = newsletterSourceDigestEnabled(day);
  let draft = await required(
    db
      .from("newsletter_drafts")
      .select(
        "id,revision,edited_by,generation_mode,approved_revision,schedule_hold,content",
      )
      .eq("edition_day", day)
      .maybeSingle(),
  );
  if (
    draft &&
    (draft.schedule_hold ||
      draft.edited_by ||
      draft.approved_revision === draft.revision ||
      draft.generation_mode !== "fallback" ||
      draft.content?.composition === "source_digest")
  )
    return { ok: true, draftPrepared: false };
  const state = await required(
    db
      .from("newsletter_preparations")
      .select("attempts,next_attempt_at,last_error,feedback")
      .eq("edition_day", day)
      .maybeSingle(),
  );
  // A persisted start consumes editorial budget even if the process dies. Only
  // a confirmed 402/429 BEFORE any draft may use the separate rejection budget.
  // The existing audit table keeps both budgets durable without changing schema.
  const runs =
    (await required(
      db
        .from("editorial_audit_logs")
        .select("id,detail")
        .eq("entity_type", "newsletter")
        .eq("entity_id", day)
        .eq("action", "newsletter_preparation_attempt")
        .order("id")
        .limit(9),
    )) ?? [];
  const legacyAttempts = runs.length
    ? Number.isInteger(runs[0].detail?.legacyAttempts)
      ? Math.max(0, Math.min(3, runs[0].detail.legacyAttempts))
      : 3
    : draft
      ? (state?.attempts ?? 0)
      : 0; // Without a draft, the legacy flow never reached the model.
  const digestRuns = digestAllowed
    ? await required(
        db
          .from("editorial_audit_logs")
          .select("id")
          .eq("entity_type", "newsletter")
          .eq("entity_id", day)
          .eq("action", "newsletter_source_digest_attempt")
          .limit(1),
      )
    : [];
  const digestWasAttempted = !!digestRuns?.length;
  const rejections = runs.filter(
    (run) => run.detail?.outcome === "gateway_rejected",
  ).length;
  const paidAttempts = legacyAttempts + runs.length - rejections;
  if (
    !digestAllowed &&
    draft &&
    (forceFallback || sendingWindow || paidAttempts >= 2 || rejections >= 6)
  ) {
    await notifyNewsletterError(
      db,
      day,
      "newsletter_editorial_approval_required",
    );
    return {
      ok: false,
      draftPrepared: false,
      fallback: true,
      error: "newsletter_editorial_approval_required",
    };
  }
  if (
    !forceFallback &&
    !sendingWindow &&
    state?.next_attempt_at &&
    Date.parse(state.next_attempt_at) > now.getTime()
  )
    return { ok: true, preparationWaiting: true };
  const attempts = Math.min(3, (state?.attempts ?? 0) + 1);
  const feedback: string[] = Array.isArray(state?.feedback)
    ? state.feedback
    : [];
  const previousCheckpoint = [...runs]
    .reverse()
    .find((run) => run.detail?.checkpoint)?.detail.checkpoint;
  let checkpoint: NewsletterEditorialDirection["checkpoint"];
  let latestDraft:
    | NonNullable<NewsletterEditorialDirection["checkpoint"]>["draft"]
    | undefined;
  let latestSourceFingerprint: string | undefined;
  const next = new Date(now.getTime() + 30 * 60_000).toISOString();
  const record = async (extra: Record<string, unknown>, alert = true) => {
    await required(
      db.from("newsletter_preparations").upsert(
        {
          edition_day: day,
          attempts,
          next_attempt_at: next,
          last_error: "newsletter_preparation_in_progress",
          feedback,
          ...extra,
        },
        { onConflict: "edition_day" },
      ),
    );
    if (alert && typeof extra.last_error === "string")
      await notifyNewsletterError(db, day, extra.last_error);
  };
  const contentHistory = history.map((p) => p.payload.content).filter(Boolean);
  const generate = (mode: "agent" | "fallback" | "source_digest") => {
    const args = [
      weekday,
      history[0]?.created_at ? new Date(history[0].created_at) : undefined,
      contentHistory,
      number,
    ] as const;
    return mode !== "agent"
      ? automaticNewsletter(...args, undefined, mode)
      : automaticNewsletter(
          ...args,
          (event) => {
            if (event.stage === "draft") {
              producedDraft = true;
              latestDraft = event.draft;
              latestSourceFingerprint = event.sourceFingerprint;
              checkpoint = undefined;
            }
            if (event.stage === "error") {
              gateway = event.gateway;
              errorAttempt = event.attempt;
            }
            if (
              event.stage === "review" &&
              !event.approved &&
              event.issues.length &&
              latestDraft &&
              latestSourceFingerprint
            )
              checkpoint = {
                draft: latestDraft,
                sourceFingerprint: latestSourceFingerprint,
                issues: event.issues,
              };
            if (
              event.stage === "review" ||
              (event.stage === "error" && event.issues?.length)
            )
              feedback.splice(
                0,
                feedback.length,
                ...(event.issues ?? [])
                  .slice(0, 10)
                  .map((s) => s.slice(0, 2000)),
              );
          },
          "agent",
          { feedback, checkpoint: previousCheckpoint },
        );
  };
  let created = false;
  let runId: number | undefined;
  let producedDraft = false;
  let gateway: NewsletterGatewayDiagnostic | undefined;
  let errorAttempt: number | undefined;
  const finishRun = async (detail: Record<string, unknown>) => {
    if (runId !== undefined)
      await required(
        db
          .from("editorial_audit_logs")
          .update({
            detail: { legacyAttempts, ...detail },
          })
          .eq("id", runId),
      );
  };
  const saveEdition = async (
    edition: { content: NewsletterContent; fingerprint: string },
    digest = false,
  ) => {
    if (!draft) throw new Error("newsletter_database_failed");
    const content = newsletterDraftContentSchema.parse(edition.content);
    if (digest)
      await validateScheduledNewsletter(
        content,
        contentHistory,
        "source_digest",
      );
    if ((await required(db.rpc("newsletter_renew", { tok: token }))) !== true)
      throw new Error("newsletter_lease_expired");
    const campaigns = await required(
      db
        .from("newsletter_campaigns")
        .select("id")
        .eq("edition_day", day)
        .limit(1),
    );
    if (campaigns?.length) return { ok: true, draftPrepared: false };
    const saved = await required(
      db
        .from("newsletter_drafts")
        .update({
          content,
          fingerprint: edition.fingerprint,
          generation_mode: digest ? "fallback" : "agent",
          revision: draft.revision + 1,
          updated_at: now.toISOString(),
        })
        .eq("id", draft.id)
        .eq("revision", draft.revision)
        .is("edited_by", null)
        .select("id")
        .maybeSingle(),
    );
    if (!saved) throw new Error("newsletter_draft_conflict");
    if (!digest) await finishRun({ outcome: "approved" });
    else
      await required(
        db.from("editorial_audit_logs").insert({
          actor: null,
          action: "newsletter_source_digest_ready",
          entity_type: "newsletter",
          entity_id: day,
          detail: {
            composition: "source_digest",
            revision: draft.revision + 1,
          },
        }),
      );
    await record({ next_attempt_at: null, last_error: null, feedback: [] });
    return {
      ok: true,
      draftPrepared: true,
      fallback: false,
      ...(digest ? { sourceDigest: true } : {}),
    };
  };
  let digestAttempted = false;
  const prepareDigest = async () => {
    digestAttempted = true;
    await required(
      db.from("editorial_audit_logs").insert({
        actor: null,
        action: "newsletter_source_digest_attempt",
        entity_type: "newsletter",
        entity_id: day,
        detail: { composition: "source_digest" },
      }),
    );
    return saveEdition(await generate("source_digest"), true);
  };
  try {
    await record({}); // Persist the retry/cost budget before any external generation.
    if (!draft) {
      const safety = await generate("fallback");
      const content = newsletterDraftContentSchema.parse(safety.content);
      if ((await required(db.rpc("newsletter_renew", { tok: token }))) !== true)
        throw new Error("newsletter_lease_expired");
      draft = await required(
        db
          .from("newsletter_drafts")
          .insert({
            content,
            fingerprint: safety.fingerprint,
            edition_day: day,
            origin: "agent",
            generation_mode: "fallback",
            edited_by: null,
          })
          .select("id,revision,edited_by,generation_mode,approved_revision")
          .single(),
      );
      created = true;
    }
    if (
      forceFallback ||
      (!digestAllowed &&
        (sendingWindow || paidAttempts >= 2 || rejections >= 6))
    ) {
      await record({
        next_attempt_at: null,
        last_error: "newsletter_editorial_approval_required",
      });
      return {
        ok: false,
        draftPrepared: created,
        fallback: true,
        error: "newsletter_editorial_approval_required",
      };
    }
    if (
      digestWasAttempted ||
      sendingWindow ||
      paidAttempts >= 2 ||
      rejections >= 6
    )
      return await prepareDigest();
    if (!draft) throw new Error("newsletter_database_failed");
    const run = await required(
      db
        .from("editorial_audit_logs")
        .insert({
          actor: null,
          action: "newsletter_preparation_attempt",
          entity_type: "newsletter",
          entity_id: day,
          detail: { legacyAttempts, outcome: "started" },
        })
        .select("id")
        .single(),
    );
    if (!run?.id) throw new Error("newsletter_database_failed");
    runId = run.id;
    const edition = await generate("agent");
    if (edition.recovered)
      await notifyNewsletterError(
        db,
        day,
        "newsletter_optional_content_recovered",
      );
    return await saveEdition(edition);
  } catch (error) {
    const code =
      error instanceof Error && /^[a-z_]+$/.test(error.message)
        ? error.message
        : "newsletter_preparation_failed";
    if (
      [
        "newsletter_database_failed",
        "newsletter_lease_expired",
        "newsletter_draft_conflict",
      ].includes(code)
    )
      throw error;
    const rejectedBeforeDraft =
      !producedDraft &&
      errorAttempt === 0 &&
      ((code === "newsletter_writer_budget_limit" && gateway?.status === 402) ||
        (code === "newsletter_writer_rate_limited" && gateway?.status === 429));
    await finishRun({
      outcome: rejectedBeforeDraft ? "gateway_rejected" : "failed",
      code,
      errorAttempt,
      ...(gateway ? { gateway } : {}),
      ...(checkpoint ? { checkpoint } : {}),
    });
    // Do not feed operational errors to the editorial model as writing advice.
    if (!feedback.length && !gateway) feedback.push(code);
    const retry = rejectedBeforeDraft
      ? rejections + 1 < 6 && paidAttempts < 2
      : paidAttempts + (runId === undefined ? 0 : 1) < 2;
    const retryAfterSeconds = Number(gateway?.retryAfter);
    const retryAfterMs =
      Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
        ? retryAfterSeconds * 1000
        : Math.max(0, Date.parse(gateway?.retryAfter ?? "") - now.getTime()) ||
          0;
    const retryAt = rejectedBeforeDraft
      ? new Date(
          now.getTime() +
            Math.max(
              code === "newsletter_writer_budget_limit"
                ? 4 * 3_600_000
                : 30 * 60_000,
              Math.min(retryAfterMs, 24 * 3_600_000),
            ),
        ).toISOString()
      : next;
    // A finite writer budget must end in a validated source digest, rather than
    // a permanently blocked placeholder. Infrastructure fallback is free too.
    if (
      digestAllowed &&
      draft &&
      !digestAttempted &&
      (!retry || !isNewsletterEditorialError(code))
    ) {
      try {
        return await prepareDigest();
      } catch (digestError) {
        if (
          digestError instanceof Error &&
          [
            "newsletter_database_failed",
            "newsletter_lease_expired",
            "newsletter_draft_conflict",
          ].includes(digestError.message)
        )
          throw digestError;
        await required(
          db.from("editorial_audit_logs").insert({
            actor: null,
            action: "newsletter_source_digest_failed",
            entity_type: "newsletter",
            entity_id: day,
            detail: {
              code:
                digestError instanceof Error &&
                /^[a-z_]+$/.test(digestError.message)
                  ? digestError.message
                  : "newsletter_digest_failed",
            },
          }),
        );
        // Keep trying source availability, without ever restarting paid writing.
        const digestCode =
          digestError instanceof Error && /^[a-z_]+$/.test(digestError.message)
            ? digestError.message
            : "newsletter_digest_failed";
        await record({
          last_error: digestCode,
          next_attempt_at: next,
          feedback,
        });
        return {
          ok: false,
          draftPrepared: created,
          fallback: true,
          preparationRetry: true,
          error: digestCode,
        };
      }
    }
    const preparationRetry = digestAttempted || !draft || retry;
    await record(
      {
        last_error: code,
        next_attempt_at: preparationRetry ? retryAt : null,
        feedback,
      },
      // Preserve feedback/checkpoint for automatic recovery before asking the
      // operator to intervene. Infrastructure and financial errors still alert.
      !preparationRetry || !isNewsletterEditorialError(code),
    );
    return {
      ok: false,
      draftPrepared: created,
      fallback: !!draft,
      preparationRetry,
      error: code,
    };
  }
}
