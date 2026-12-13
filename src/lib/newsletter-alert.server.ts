import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { EDITORIAL_ALERT_RECIPIENT } from "../../supabase/functions/_shared/editorial-alert";

const editorialCodes = [
  "newsletter_editorial_approval_required",
  "newsletter_writer_review_failed",
  "newsletter_writer_evidence_invalid",
  "newsletter_writer_opening_invalid",
  "newsletter_writer_source_mismatch",
  "newsletter_writer_length_invalid",
  "newsletter_writer_sales_headline",
  "newsletter_writer_repeated_opening",
  "newsletter_writer_invalid_output",
  "newsletter_writer_editorial_copy_required",
];

export function isNewsletterEditorialError(code: string) {
  return editorialCodes.includes(code);
}

/** Same operations destination as articles; one accepted alert per edition/error. */
export async function notifyNewsletterError(
  db: SupabaseClient,
  day: string,
  code: string,
) {
  if (code === "newsletter_busy" || !/^\d{4}-\d{2}-\d{2}$/.test(day))
    return true;
  const reason = /^[a-z0-9_]{1,100}$/.test(code)
    ? code
    : "newsletter_operation_failed";
  const category = isNewsletterEditorialError(reason)
    ? "newsletter_editorial_preparation_failed"
    : reason;
  const identity = `${day}:${category}`;
  const identities =
    category === "newsletter_editorial_preparation_failed"
      ? [identity, ...editorialCodes.map((code) => `${day}:${code}`)]
      : [identity];
  const explanations: Record<string, string> = {
    newsletter_writer_budget_limit:
      "O gateway de IA recusou uma chamada com HTTP 402. A preparação distingue essa recusa de reprovação editorial e pode tentar novamente com intervalo e limite. Um bloqueio financeiro persistente exige regularizar o serviço; a automação não compra créditos nem libera conteúdo reprovado.",
    newsletter_writer_rate_limited:
      "O gateway limitou temporariamente as chamadas (HTTP 429). A preparação respeita o intervalo e um limite separado de novas tentativas, sem liberar conteúdo reprovado.",
    newsletter_spam_complaint_contact_suppressed:
      "Uma pessoa marcou esta edição como spam. O contato foi suprimido; a denúncia não pausa a automação dos demais inscritos.",
    newsletter_recipient_bounced:
      "O provedor devolveu uma entrega desta edição. O contato foi suprimido; confira os recibos no painel.",
    newsletter_recipient_failed:
      "O provedor informou falha em uma entrega desta edição. Confira o motivo e os recibos no painel antes de qualquer reenvio.",
    newsletter_webhook_record_failed:
      "Não foi possível registrar um recibo do provedor. O webhook sinalizou falha para permitir nova tentativa; confira o estado no painel.",
  };
  try {
    const prior = await db
      .from("editorial_audit_logs")
      .select("action,created_at")
      .eq("entity_type", "newsletter")
      .in("entity_id", identities)
      .in("action", ["newsletter_alert_sent", "newsletter_alert_failed"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (prior.error) throw new Error("newsletter_alert_audit_failed");
    if (
      prior.data?.action === "newsletter_alert_sent" ||
      (prior.data && Date.parse(prior.data.created_at) > Date.now() - 600_000)
    )
      return prior.data?.action === "newsletter_alert_sent";
    const settings = await db
      .from("newsletter_settings")
      .select("from_email")
      .eq("singleton", true)
      .single();
    const key = process.env.RESEND_API_KEY,
      gateway = process.env.LOVABLE_API_KEY;
    if (settings.error || !settings.data?.from_email || !key)
      throw new Error("newsletter_alert_not_configured");
    const response = await fetch(
      gateway
        ? "https://connector-gateway.lovable.dev/resend/emails"
        : "https://api.resend.com/emails",
      {
        method: "POST",
        redirect: "manual",
        signal: AbortSignal.timeout(12_000),
        headers: {
          Authorization: `Bearer ${gateway ?? key}`,
          ...(gateway ? { "X-Connection-Api-Key": key } : {}),
          "Content-Type": "application/json",
          "Idempotency-Key": `newsletter-error-${createHash("sha256").update(identity).digest("hex")}`,
        },
        body: JSON.stringify({
          from: settings.data.from_email,
          to: [EDITORIAL_ALERT_RECIPIENT],
          subject: `Vitale: newsletter de ${day} precisa de atenção`,
          text: `A newsletter de ${day} precisa de atenção.\nMotivo: ${reason}\n${explanations[reason] ?? "A automação tentará recuperar o que for seguro; este alerta não confirma envio da edição."}\nConfira o estado e a prévia no painel:\nhttps://vitalemobilidade.com/admin/newsletter`,
        }),
      },
    );
    if (!response.ok) throw new Error("newsletter_alert_delivery_failed");
    const receipt = await response.json();
    if (typeof receipt?.id !== "string" || !receipt.id)
      throw new Error("newsletter_alert_delivery_failed");
    const saved = await db.from("editorial_audit_logs").insert({
      actor: null,
      action: "newsletter_alert_sent",
      entity_type: "newsletter",
      entity_id: identity,
      detail: { day, code: reason, category, provider_id: receipt.id },
    });
    if (saved.error) throw new Error("newsletter_alert_audit_failed");
    return true;
  } catch {
    console.error("[newsletter] newsletter_alert_failed", day, reason);
    try {
      await db.from("editorial_audit_logs").insert({
        actor: null,
        action: "newsletter_alert_failed",
        entity_type: "newsletter",
        entity_id: identity,
        detail: { day, code: reason, category },
      });
    } catch {
      /* Never mask the original preparation/delivery result. */
    }
    return false;
  }
}
