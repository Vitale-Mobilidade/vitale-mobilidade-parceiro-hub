import { createHash } from "node:crypto";
import {
  newsletterDeliveryMode,
  newsletterSourceDigestEnabled,
} from "./newsletter-source-digest";
import { notifyNewsletterError } from "./newsletter-alert.server";
import {
  assertNewsletterEditorial,
  assertNewsletterArticleImages,
} from "./newsletter-delivery-policy";
import { newsletterCampaignEngagement } from "./newsletter-engagement.server";
import { newsletterHistory } from "./newsletter-edition-history.server";
import {
  newsletterRewriteAction,
  processNewsletterRewrite,
} from "./newsletter-rewrites.server";
import {
  newsletterCampaignPreview,
  newsletterCampaignReports,
} from "./newsletter-history.server";
import { newsletterMetrics } from "./newsletter-metrics.server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { prepareNewsletterDraft } from "./newsletter-preparation.server";
import { newsletterPreparation } from "./newsletter-preparation";
import { newsletterDraftContentSchema } from "./newsletter-drafts";
import {
  newsletterWindow,
  newsletterSendAllowed,
  renderResendNewsletter,
  type NewsletterContent,
  type NewsletterSegment,
} from "./newsletter";
import {
  automaticNewsletter,
  recoverNewsletterAvailability,
  validateScheduledNewsletter,
  validateNewsletterCurrentOffers,
} from "./newsletter-sources.server";
import {
  ResendNewsletter,
  ResendFault,
  type ResendUsage,
} from "./resend-newsletter.server";

export type NewsletterSettings = {
  enabled: boolean;
  from_email: string;
  reply_to: string;
  segments: Partial<Record<NewsletterSegment, string>>;
  last_error: string | null;
  retry_until?: string | null;
};
type Campaign = {
  id: string;
  edition_day: string;
  segment: NewsletterSegment;
  status: string;
  payload: { content: NewsletterContent; generationMode?: string };
  resend_id: string | null;
  manual_send_until?: string | null;
};
type Recipient = {
  id: string;
  person_name: string;
  email: string;
  resend_contact_id: string | null;
  consent_at: string;
  synced: boolean;
};
const GROUPS: NewsletterSegment[] = ["general"];
const UUID = /^[0-9a-f-]{36}$/i;
const errorCode = (error: unknown) =>
  error instanceof ResendFault
    ? error.message
    : error instanceof Error && /^[a-z_]+$/.test(error.message)
      ? error.message
      : "newsletter_operation_failed";
function dbClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("database_not_configured");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
function provider() {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error("resend_not_configured");
  return new ResendNewsletter(key, fetch, 650, process.env.LOVABLE_API_KEY);
}
async function must<T>(
  operation: PromiseLike<{ data: T; error: unknown }>,
): Promise<T> {
  const { data, error } = await operation;
  if (error) throw new Error("newsletter_database_failed");
  return data;
}
async function settings(db: SupabaseClient): Promise<NewsletterSettings> {
  const result = await must(
    db
      .from("newsletter_settings")
      .select("enabled,from_email,reply_to,segments,last_error,retry_until")
      .eq("singleton", true)
      .single(),
  );
  if (!result) throw new Error("newsletter_database_failed");
  return result;
}
async function updateCampaign(
  db: SupabaseClient,
  id: string,
  change: Record<string, unknown>,
) {
  await must(db.from("newsletter_campaigns").update(change).eq("id", id));
}
async function lock(db: SupabaseClient) {
  const token = await must(db.rpc("newsletter_acquire"));
  if (!token) throw new Error("newsletter_busy");
  return token as string;
}
async function renew(db: SupabaseClient, tok: string) {
  if ((await must(db.rpc("newsletter_renew", { tok }))) !== true)
    throw new Error("newsletter_lease_expired");
}
async function currentRecipients(
  db: SupabaseClient,
  id: string,
): Promise<Recipient[]> {
  return (
    (await must(db.rpc("newsletter_live_recipients", { p_campaign: id }))) ?? []
  );
}
async function suppress(db: SupabaseClient, id: string) {
  await must(
    db
      .from("newsletter_subscriptions")
      .update({
        status: "unsubscribed",
        delivery_enabled: false,
        suppressed_at: new Date().toISOString(),
      })
      .eq("id", id),
  );
}
async function ensureSegment(
  db: SupabaseClient,
  resend: ResendNewsletter,
  s: NewsletterSettings,
  _group: NewsletterSegment,
) {
  // One dedicated provider segment, reused only after the previous broadcast finishes.
  // All eligible subscribers receive the General edition.
  const segmentName = "Vitale newsletter";
  if (s.segments.general) {
    const found = await resend.call<{ id: string; name: string }>(
      `/segments/${s.segments.general}`,
    );
    if (found.name !== segmentName) throw new Error("segment_not_dedicated");
    return s.segments.general!;
  }
  const list = await resend.list<{ id: string; name: string }>("/segments");
  let id = list.find((x) => x.name === segmentName)?.id;
  if (!id) {
    const usage = await resend.call<ResendUsage>("/usage");
    if (
      !Number.isFinite(usage.segments?.used) ||
      usage.segments.used >= Math.min(3, usage.segments.limit ?? 3)
    )
      throw new Error("free_segment_limit");
    const created = await resend.call<{ id: string }>("/segments", "POST", {
      name: segmentName,
    });
    id = created.id;
  }
  if (!id || !UUID.test(id)) throw new Error("invalid_segment_ack");
  s.segments = Object.fromEntries(GROUPS.map((group) => [group, id]));
  await must(
    db
      .from("newsletter_settings")
      .update({ segments: s.segments })
      .eq("singleton", true),
  );
  return id;
}
async function pause(db: SupabaseClient, code: string) {
  // OFF stops every later stage and the signed dispatcher, while preserving the ledger.
  await must(
    db
      .from("newsletter_settings")
      .update({ enabled: false, last_error: code })
      .eq("singleton", true),
  );
  await notifyNewsletterError(db, newsletterWindow(new Date()).day, code);
}
export async function processNewsletterCampaign(
  db: SupabaseClient,
  resend: ResendNewsletter,
  s: NewsletterSettings,
  c: Campaign,
  tok: string,
) {
  if (["creating", "submitting", "uncertain"].includes(c.status)) {
    // A killed process may have already submitted. Reconcile by immutable provider ID; never submit again.
    if (c.resend_id) {
      const remote = await resend.call<{ status: string; sent_at?: string }>(
        `/broadcasts/${c.resend_id}`,
      );
      if (["queued", "sending", "scheduled", "sent"].includes(remote.status)) {
        await updateCampaign(db, c.id, {
          status: remote.status === "sent" ? "sent" : "submitted",
          submitted_at: new Date().toISOString(),
          sent_at: remote.sent_at ?? null,
        });
        return;
      }
    }
    await updateCampaign(db, c.id, {
      status: "uncertain",
      last_error: "manual_reconciliation_required",
    });
    await pause(db, "manual_reconciliation_required");
    return;
  }
  assertNewsletterEditorial(c.payload.content, c.payload.generationMode);
  assertNewsletterArticleImages(c.payload.content);
  await validateNewsletterCurrentOffers(
    c.payload.content,
    c.payload.generationMode,
  );
  if (c.segment !== "general") throw new Error("legacy_segment_campaign");
  const segment = await ensureSegment(db, resend, s, c.segment);
  let live = await currentRecipients(db, c.id);
  if (live.length > 1000) throw new Error("free_contact_limit");
  for (const recipient of live.filter((r) => !r.synced).slice(0, 50)) {
    await renew(db, tok);
    const contact = await resend.ensureContact(
      recipient.email,
      recipient.person_name,
    );
    if (!contact) {
      await suppress(db, recipient.id);
      continue;
    }
    // Recheck consent after network calls, before adding a contact to the sending segment.
    const stillLive = (await currentRecipients(db, c.id)).find(
      (r) => r.id === recipient.id,
    );
    if (!stillLive) continue;
    await resend.call(`/contacts/${contact.id}/segments/${segment}`, "POST");
    await must(
      db
        .from("newsletter_subscriptions")
        .update({ resend_contact_id: contact.id })
        .eq("id", recipient.id),
    );
    await must(
      db
        .from("newsletter_recipients")
        .update({ synced: true })
        .eq("campaign_id", c.id)
        .eq("subscription_id", recipient.id),
    );
  }
  live = await currentRecipients(db, c.id);
  if (live.some((r) => !r.synced)) return;
  let members = await resend.members(segment);
  for (const member of members.filter((m) => m.unsubscribed)) {
    const recipient = live.find((r) => r.resend_contact_id === member.id);
    if (recipient) await suppress(db, recipient.id);
  }
  live = await currentRecipients(db, c.id);
  const wanted = new Set(live.map((r) => r.resend_contact_id));
  const extra = members.filter((m) => !wanted.has(m.id));
  for (const member of extra.slice(0, 50)) {
    await renew(db, tok);
    await resend.call(`/contacts/${member.id}/segments/${segment}`, "DELETE");
  }
  if (extra.length > 50) return;
  members = await resend.members(segment);
  const actual = members
    .filter((m) => !m.unsubscribed)
    .map((m) => m.id)
    .sort();
  const expected = live.map((r) => r.resend_contact_id).sort();
  if (JSON.stringify(actual) !== JSON.stringify(expected))
    throw new Error("audience_mismatch");
  if (!live.length) {
    await updateCampaign(db, c.id, {
      status: "skipped",
      last_error: "no_eligible_recipients",
    });
    return;
  }
  // Snapshot is frozen. A creating marker survives a crash before saving the upstream ID.
  if (!c.resend_id) {
    await renew(db, tok);
    await updateCampaign(db, c.id, { status: "creating" });
    const rendered = renderResendNewsletter(c.payload.content, c.segment);
    let created: { id: string };
    try {
      created = await resend.call("/broadcasts", "POST", {
        segment_id: segment,
        from: `Vitale Mobilidade <${s.from_email}>`,
        reply_to: s.reply_to,
        name: `Vitale ${c.edition_day} ${c.segment} ${c.id}`,
        subject: c.payload.content.subject,
        ...rendered,
      });
    } catch (e) {
      const uncertain = e instanceof ResendFault && e.uncertain;
      await updateCampaign(db, c.id, {
        status: uncertain ? "uncertain" : "syncing",
        last_error: errorCode(e),
      });
      if (uncertain) await pause(db, "broadcast_create_uncertain");
      throw e;
    }
    if (!created.id || !UUID.test(created.id)) {
      await updateCampaign(db, c.id, { status: "uncertain" });
      await pause(db, "invalid_broadcast_ack");
      return;
    }
    c.resend_id = created.id;
    await updateCampaign(db, c.id, { status: "ready", resend_id: created.id });
  }
  if (!newsletterSendAllowed(c.edition_day, c.manual_send_until, new Date()))
    return;
  // Final safety boundary: active settings + current consent + exact audience before submission.
  const fresh = await settings(db);
  if (
    !fresh.enabled ||
    fresh.from_email !== s.from_email ||
    fresh.reply_to !== s.reply_to
  )
    return;
  const latest = await currentRecipients(db, c.id);
  if (
    JSON.stringify(latest.map((r) => r.resend_contact_id).sort()) !==
    JSON.stringify(expected)
  )
    return;
  await validateNewsletterCurrentOffers(
    c.payload.content,
    c.payload.generationMode,
  );
  await renew(db, tok);
  if (!newsletterSendAllowed(c.edition_day, c.manual_send_until, new Date()))
    return;
  await updateCampaign(db, c.id, {
    status: "submitting",
    submitted_at: new Date().toISOString(),
  });
  try {
    const sent = await resend.call<{ id: string }>(
      `/broadcasts/${c.resend_id}/send`,
      "POST",
      {},
    );
    if (sent.id !== c.resend_id) throw new ResendFault(200, true);
  } catch (e) {
    const uncertain = e instanceof ResendFault && e.uncertain;
    await updateCampaign(db, c.id, {
      status: uncertain ? "uncertain" : "ready",
      last_error: errorCode(e),
    });
    if (uncertain) await pause(db, "broadcast_send_uncertain");
    throw e;
  }
  // Persisting an acknowledged send can fail. Leave submitting intact so the next tick reconciles, never resends.
  await updateCampaign(db, c.id, { status: "submitted", last_error: null });
}
export async function newsletterTick(request: Request): Promise<Response> {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (
    !request.headers.get("x-worker-signature") ||
    !request.headers.get("x-worker-issued-at")
  )
    return new Response(null, { status: 403 });
  let db: SupabaseClient;
  try {
    db = dbClient();
  } catch {
    return Response.json({ error: "database_not_configured" }, { status: 503 });
  }
  const { data: authorized, error } = await db.rpc("newsletter_authorize", {
    signature: request.headers.get("x-worker-signature"),
    issued_at: request.headers.get("x-worker-issued-at"),
  });
  if (error || authorized !== true) return new Response(null, { status: 403 });
  let tok: string | undefined;
  let editorialPhase = false;
  try {
    const s = await settings(db);
    if (request.headers.get("x-newsletter-mode") === "preview") {
      editorialPhase = true;
      tok = await lock(db);
      const nextNumber = await must(db.rpc("newsletter_next_edition_number"));
      const history = await newsletterHistory(db);
      const edition = await automaticNewsletter(
        new Date().getUTCDay(),
        undefined,
        history.map((p) => p.payload.content),
        nextNumber,
      );
      return Response.json({
        ok: true,
        preview: true,
        content: edition.content,
        ...renderResendNewsletter(edition.content),
      });
    }
    const clock = newsletterWindow(new Date());
    const preparation = newsletterPreparation(new Date());
    tok = await lock(db);
    if (s.last_error === "newsletter_busy")
      await must(
        db
          .from("newsletter_settings")
          .update({ last_error: null })
          .eq("singleton", true)
          .eq("last_error", "newsletter_busy"),
      );
    const requested =
      s.enabled && !clock.due && [1, 3, 5].includes(clock.weekday)
        ? await must(
            db
              .from("newsletter_drafts")
              .select(
                "revision,approved_revision,manual_send_until,schedule_hold",
              )
              .eq("edition_day", clock.day)
              .maybeSingle(),
          )
        : null;
    const manualDue =
      requested != null &&
      !requested.schedule_hold &&
      Number.isInteger(requested.revision) &&
      requested.revision > 0 &&
      requested.approved_revision === requested.revision &&
      newsletterSendAllowed(clock.day, requested.manual_send_until, new Date());
    if ((!clock.due && !manualDue) || !s.enabled) {
      editorialPhase = true;
      if (await processNewsletterRewrite(db, tok))
        return Response.json({ ok: true, rewriteProcessed: true });
      if (s.enabled && preparation.due) {
        const history = await newsletterHistory(db, preparation.day);
        const number = await must(db.rpc("newsletter_next_edition_number"));
        return Response.json(
          await prepareNewsletterDraft(
            db,
            preparation.day,
            preparation.weekday,
            tok,
            history,
            number,
            false,
            new Date(),
            request.headers.get("x-newsletter-mode") === "prepare-fallback",
          ),
        );
      }
      editorialPhase = false;
    }
    if (!s.enabled) return Response.json({ ok: true, enabled: false });
    if (s.retry_until && Date.parse(s.retry_until) > Date.now())
      return Response.json({ ok: true, waiting: true });
    const submitted = ((await must(
      db
        .from("newsletter_campaigns")
        .select("id,edition_day,segment,status,payload,resend_id")
        .eq("status", "submitted"),
    )) ?? []) as Campaign[];
    // No provider traffic for an idle tick or a completed edition. Preparation
    // and campaign formation use local/source data; only transport needs Resend.
    let resend: ResendNewsletter | undefined;
    const transport = async () => {
      if (resend) return resend;
      resend = provider();
      await resend.verifySender(s.from_email);
      if (/^resend_(network|429|5\d\d)$/.test(s.last_error ?? ""))
        await must(
          db
            .from("newsletter_settings")
            .update({ last_error: null, retry_until: null })
            .eq("singleton", true)
            .eq("last_error", s.last_error),
        );
      return resend;
    };
    for (const c of submitted) {
      const resend = await transport();
      const remote = await resend.call<{ status: string; sent_at?: string }>(
        `/broadcasts/${c.resend_id}`,
      );
      if (remote.status === "sent")
        await updateCampaign(db, c.id, {
          status: "sent",
          sent_at: remote.sent_at ?? new Date().toISOString(),
        });
      else if (["failed", "canceled"].includes(remote.status)) {
        await pause(db, "provider_campaign_failed");
        return Response.json({ ok: false, error: "provider_campaign_failed" });
      } else return Response.json({ ok: true, waiting: true }); // Keep segment frozen while Resend processes it.
    }
    const unfinished = ((await must(
      db
        .from("newsletter_campaigns")
        .select(
          "id,edition_day,segment,status,payload,resend_id,manual_send_until",
        )
        .in("status", [
          "syncing",
          "creating",
          "ready",
          "submitting",
          "uncertain",
        ])
        .order("created_at")
        .limit(1),
    )) ?? []) as Campaign[];
    if (unfinished.length) {
      const resend = await transport();
      const campaign = unfinished[0];
      if (campaign.manual_send_until) {
        if (
          ["creating", "submitting", "uncertain"].includes(campaign.status) ||
          newsletterSendAllowed(
            campaign.edition_day,
            campaign.manual_send_until,
            new Date(),
          )
        ) {
          await processNewsletterCampaign(db, resend, s, campaign, tok);
        } else {
          await updateCampaign(db, campaign.id, {
            status: "paused",
            last_error: "newsletter_manual_window_expired",
          });
        }
        return Response.json({ ok: true });
      }
      if (campaign.edition_day !== newsletterWindow(new Date()).day) {
        await updateCampaign(db, unfinished[0].id, {
          status: "paused",
          last_error: "missed_sending_window",
        });
        await pause(db, "missed_sending_window");
        return Response.json({ ok: false, error: "missed_sending_window" });
      }
      await processNewsletterCampaign(db, resend, s, unfinished[0], tok);
      return Response.json({ ok: true });
    }
    if (request.headers.get("x-newsletter-mode") === "prepare-fallback") {
      if (!preparation.due)
        return Response.json(
          { ok: false, error: "newsletter_preparation_outside_window" },
          { status: 400 },
        );
      const history = await newsletterHistory(db, preparation.day);
      const number = await must(db.rpc("newsletter_next_edition_number"));
      return Response.json(
        await prepareNewsletterDraft(
          db,
          preparation.day,
          preparation.weekday,
          tok,
          history,
          number,
          false,
          new Date(),
          true,
        ),
      );
    }
    const window = newsletterWindow(new Date());
    if (!window.due && (!manualDue || clock.day !== window.day))
      return Response.json({ ok: true, due: false });
    // Once all cohorts exist for the day, never pay to rewrite the same edition on every cron tick.
    const existing = await must(
      db
        .from("newsletter_campaigns")
        .select("segment,payload,fingerprint")
        .eq("edition_day", window.day),
    );
    if ((existing?.length ?? 0) > 0)
      return Response.json({ ok: true, prepared: false });
    const draft = await must(
      db
        .from("newsletter_drafts")
        .select(
          "id,revision,content,fingerprint,generation_mode,approved_revision,manual_send_until,schedule_hold",
        )
        .eq("edition_day", window.day)
        .maybeSingle(),
    );
    if (
      !draft ||
      (newsletterSourceDigestEnabled(window.day) &&
        draft.generation_mode === "fallback" &&
        draft.content?.composition !== "source_digest" &&
        draft.approved_revision !== draft.revision &&
        !draft.schedule_hold)
    ) {
      editorialPhase = true;
      const history = await newsletterHistory(db, window.day);
      const number = await must(db.rpc("newsletter_next_edition_number"));
      return Response.json(
        await prepareNewsletterDraft(
          db,
          window.day,
          window.weekday,
          tok,
          history,
          number,
          true,
        ),
      );
    }
    if (draft.schedule_hold)
      return Response.json({ ok: true, prepared: false, held: true });
    editorialPhase = true;
    const history = await newsletterHistory(db, window.day);
    if (!draft.fingerprint)
      throw new Error("newsletter_scheduled_draft_invalid");
    const approved =
      Number.isInteger(draft.revision) &&
      draft.revision > 0 &&
      draft.approved_revision === draft.revision;
    if (
      !window.due &&
      (!approved ||
        !newsletterSendAllowed(window.day, draft.manual_send_until, new Date()))
    )
      return Response.json({ ok: true, due: false });
    const content = newsletterDraftContentSchema.parse(draft.content);
    const mode = newsletterDeliveryMode(
      content,
      approved ? "human" : draft.generation_mode,
    );
    assertNewsletterEditorial(content, mode);
    let edition: { content: NewsletterContent; fingerprint: string } = {
      content: approved ? draft.content : content,
      fingerprint: draft.fingerprint,
    };
    const recovered =
      approved || mode === "source_digest"
        ? null
        : await recoverNewsletterAvailability(content);
    if (recovered?.changed) {
      await notifyNewsletterError(
        db,
        window.day,
        "newsletter_optional_content_recovered",
      );
      edition = {
        content: recovered.content,
        fingerprint: createHash("sha256")
          .update(JSON.stringify(recovered.content))
          .digest("hex"),
      };
    }
    await validateScheduledNewsletter(
      edition.content,
      history.map((p) => p.payload.content),
      mode,
    );
    if (recovered?.changed) {
      const updated = await must(
        db
          .from("newsletter_drafts")
          .update({
            content: edition.content,
            fingerprint: edition.fingerprint,
            revision: draft.revision + 1,
            updated_at: new Date().toISOString(),
          })
          .eq("id", draft.id)
          .eq("revision", draft.revision)
          .select("id")
          .maybeSingle(),
      );
      if (!updated) throw new Error("newsletter_draft_conflict");
    }
    await renew(db, tok);
    if (
      !newsletterSendAllowed(
        window.day,
        approved ? draft.manual_send_until : null,
        new Date(),
      )
    )
      return Response.json({ ok: true, due: false });
    editorialPhase = false;
    for (const group of GROUPS)
      await must(
        db.rpc("newsletter_form_campaign", {
          p_day: window.day,
          p_segment: group,
          p_payload: {
            content: edition.content,
            generationMode: mode,
            ...(approved ? { approvedRevision: draft.revision } : {}),
          },
          p_fingerprint: edition.fingerprint,
          tok,
        }),
      );
    return Response.json({ ok: true, prepared: true });
  } catch (e) {
    const code = errorCode(e);
    // A concurrent tick owns the lease. Do not overwrite its operation status.
    if (!tok && code === "newsletter_busy")
      return Response.json({ ok: false, error: code }, { status: 409 });
    if (tok)
      await notifyNewsletterError(db, newsletterWindow(new Date()).day, code);
    if (
      tok &&
      !editorialPhase &&
      !["newsletter_sources_unavailable", "newsletter_no_active_bike"].includes(
        code,
      ) &&
      !(
        e instanceof ResendFault &&
        (e.status === 429 || e.status >= 500 || e.status === 0)
      )
    )
      await pause(db, code).catch(() => undefined);
    else
      await db
        .from("newsletter_settings")
        .update({
          last_error: code,
          ...(e instanceof ResendFault && e.status === 429
            ? {
                retry_until: new Date(
                  Math.max(Date.now() + 300_000, e.retryAt ?? 0),
                ).toISOString(),
              }
            : {}),
        })
        .eq("singleton", true);
    return Response.json(
      { ok: false, error: code },
      { status: code === "newsletter_busy" ? 409 : 503 },
    );
  } finally {
    if (tok) await db.rpc("newsletter_release", { tok });
  }
}

const configSchema = z
  .object({
    action: z.literal("configure"),
    from_email: z.string().email().max(254),
    reply_to: z.string().email().max(254),
  })
  .strict();
export async function newsletterAdmin(request: Request): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  let db: SupabaseClient;
  try {
    db = dbClient();
  } catch {
    return Response.json(
      { error: "database_not_configured" },
      { status: 503, headers },
    );
  }
  const token = request.headers
    .get("Authorization")
    ?.match(/^Bearer (.+)$/)?.[1];
  if (!token || token.length > 4000)
    return new Response(null, { status: 401, headers });
  const { data: auth, error } = await db.auth.getUser(token);
  if (error || !auth.user) return new Response(null, { status: 401, headers });
  const membership = await db
    .from("editorial_admin_memberships")
    .select("role,active")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (
    membership.error ||
    membership.data?.active !== true ||
    membership.data.role !== "admin"
  )
    return new Response(null, { status: 403, headers });
  let tok: string | undefined;
  try {
    if (request.method === "GET") {
      const s = await settings(db);
      const [total, eligible, legacy, suppressed, campaigns] =
        await Promise.all([
          db
            .from("newsletter_subscriptions")
            .select("id", { head: true, count: "exact" }),
          db
            .from("newsletter_subscriptions")
            .select("id", { head: true, count: "exact" })
            .eq("status", "interested")
            .eq("consent_version", "v2")
            .is("suppressed_at", null),
          db
            .from("newsletter_subscriptions")
            .select("id", { head: true, count: "exact" })
            .neq("consent_version", "v2"),
          db
            .from("newsletter_subscriptions")
            .select("id", { head: true, count: "exact" })
            .eq("status", "unsubscribed"),
          db.rpc("newsletter_campaign_report"),
        ]);
      if ([total, eligible, legacy, suppressed, campaigns].some((r) => r.error))
        throw new Error("newsletter_database_failed");
      const campaignSubjects =
        (await must(
          db
            .from("newsletter_campaigns")
            .select("id,payload")
            .order("edition_day", { ascending: false })
            .limit(20),
        )) ?? [];
      return Response.json(
        {
          settings: s,
          configured: !!process.env.RESEND_API_KEY,
          webhookConfigured: !!process.env.RESEND_WEBHOOK_SECRET,
          audience: {
            total: total.count,
            eligible: eligible.count,
            legacy: legacy.count,
            suppressed: suppressed.count,
          },
          campaigns: (campaigns.data ?? []).map((campaign: { id: string }) => ({
            ...campaign,
            subject:
              campaignSubjects.find((d) => d.id === campaign.id)?.payload
                ?.content?.subject ?? null,
          })),
        },
        { headers },
      );
    }
    if (request.method !== "POST")
      return new Response(null, { status: 405, headers });
    const raw = await request.text();
    if (raw.length > 65000) return new Response(null, { status: 413, headers });
    const body = JSON.parse(raw) as Record<string, unknown>;
    if (body.action === "edition_preview") {
      const input = z
        .object({ action: z.literal("edition_preview"), id: z.string().uuid() })
        .strict()
        .parse(body);
      const draft = await must(
        db
          .from("newsletter_drafts")
          .select("id,revision,edition_day,content")
          .eq("id", input.id)
          .single(),
      );
      if (!draft) throw new Error("newsletter_drafts_unavailable");
      return Response.json(
        {
          ...renderResendNewsletter(draft.content),
          subject: draft.content.subject,
          source: "draft",
          draft: {
            id: draft.id,
            revision: draft.revision,
            day: draft.edition_day,
          },
        },
        { headers },
      );
    }
    if (body.action === "campaign_engagement") {
      return Response.json(
        await newsletterCampaignEngagement(db, provider, body),
        { headers },
      );
    }
    if (body.action === "campaign_reports") {
      z.object({ action: z.literal("campaign_reports") })
        .strict()
        .parse(body);
      return Response.json(await newsletterCampaignReports(db, provider), {
        headers,
      });
    }
    if (body.action === "campaign_preview") {
      return Response.json(
        await newsletterCampaignPreview(db, provider, body),
        { headers },
      );
    }
    if (body.action === "metrics") {
      z.object({ action: z.literal("metrics") })
        .strict()
        .parse(body);
      return Response.json(await newsletterMetrics(db), { headers });
    }
    if (body.action === "people") {
      const input = z
        .object({
          action: z.literal("people"),
          filter: z.enum([
            "all",
            "eligible",
            "legacy",
            "suppressed",
            "recipients",
            "delivered",
            "failed",
            "unknown",
          ]),
          campaign: z.string().uuid().nullable().default(null),
          page: z.number().int().min(0).max(100000).default(0),
        })
        .strict()
        .parse(body);
      const result = await must(
        db.rpc("newsletter_people", {
          p_filter: input.filter,
          p_campaign: input.campaign,
          p_page: input.page,
        }),
      );
      return Response.json(result, { headers });
    }
    if (typeof body.action === "string" && body.action.startsWith("draft_")) {
      tok = await lock(db);
      if (
        [
          "draft_prompt",
          "draft_prompt_preview",
          "draft_prompt_apply",
          "draft_prompt_discard",
        ].includes(String(body.action))
      ) {
        return Response.json(
          await newsletterRewriteAction(db, auth.user.id, body),
          { headers },
        );
      }
      if (
        [
          "draft_approve",
          "draft_send_now",
          "draft_unschedule",
          "draft_reschedule",
        ].includes(body.action)
      ) {
        const { approveNewsletterDraft } =
          await import("./newsletter-approval.server");
        return Response.json(
          await approveNewsletterDraft(db, auth.user.id, tok, body),
          { headers },
        );
      }
      if (body.action === "draft_prepare_fallback") {
        const preparation = newsletterPreparation(new Date());
        if (!preparation.due)
          throw new Error("newsletter_preparation_outside_window");
        const history = await newsletterHistory(db, preparation.day);
        const number = await must(db.rpc("newsletter_next_edition_number"));
        const prepared = await prepareNewsletterDraft(
          db,
          preparation.day,
          preparation.weekday,
          tok,
          history,
          number,
          false,
          new Date(),
          true,
        );
        if (
          !prepared.ok &&
          prepared.error !== "newsletter_editorial_approval_required"
        )
          throw new Error(prepared.error);
        const draft = await must(
          db
            .from("newsletter_drafts")
            .select(
              "id,revision,origin,edition_day,generation_mode,updated_at,content",
            )
            .eq("edition_day", preparation.day)
            .single(),
        );
        return Response.json({ draft }, { headers });
      }
      const { newsletterDraftAction } =
        await import("./newsletter-drafts.server");
      return Response.json(
        await newsletterDraftAction(db, auth.user.id, body),
        { headers },
      );
    }
    if (raw.length > 2000) return new Response(null, { status: 413, headers });
    tok = await lock(db);
    const s = await settings(db);
    if (body.action === "configure") {
      const config = configSchema.parse(body);
      if (s.enabled) throw new Error("pause_before_configuring");
      await must(
        db
          .from("newsletter_settings")
          .update({
            from_email: config.from_email.toLowerCase(),
            reply_to: config.reply_to.toLowerCase(),
            updated_at: new Date().toISOString(),
          })
          .eq("singleton", true),
      );
    } else if (body.action === "prepare") {
      if (s.enabled) throw new Error("pause_before_configuring");
      const resend = provider();
      await resend.verifySender(s.from_email);
      await ensureSegment(db, resend, s, "general");
    } else if (body.action === "enable" || body.action === "pause") {
      if (body.action === "enable") {
        const resend = provider();
        await resend.verifySender(s.from_email);
        if (!process.env.RESEND_WEBHOOK_SECRET)
          throw new Error("webhook_not_configured");
        const problems = await must(
          db
            .from("newsletter_campaigns")
            .select("id")
            .in("status", [
              "uncertain",
              "creating",
              "submitting",
              "paused",
              "failed",
            ])
            .limit(1),
        );
        if (problems?.length) throw new Error("manual_reconciliation_required");
        if (!s.segments.general) throw new Error("prepare_segments_first");
        const usage = await resend.call<ResendUsage>("/usage");
        if (usage.contacts.used >= Math.min(1000, usage.contacts.limit))
          throw new Error("free_contact_limit");
      }
      await must(
        db.rpc("newsletter_set_enabled", {
          p_enabled: body.action === "enable",
          actor_id: auth.user.id,
        }),
      );
    } else if (body.action === "preview") {
      const nextNumber = await must(db.rpc("newsletter_next_edition_number"));
      const edition = await automaticNewsletter(
        new Date().getUTCDay(),
        undefined,
        (await newsletterHistory(db)).map((p) => p.payload.content),
        nextNumber,
      );
      const draft = await must(
        db
          .from("newsletter_drafts")
          .insert({
            content: edition.content,
            origin: "agent",
            edited_by: auth.user.id,
          })
          .select("id,revision,origin,updated_at,content")
          .single(),
      );
      return Response.json(
        {
          draft,
          content: edition.content,
          ...renderResendNewsletter(edition.content),
        },
        { headers },
      );
    } else throw new Error("invalid_action");
    return Response.json({ ok: true }, { headers });
  } catch (e) {
    return Response.json({ error: errorCode(e) }, { status: 400, headers });
  } finally {
    if (tok) await db.rpc("newsletter_release", { tok });
  }
}
