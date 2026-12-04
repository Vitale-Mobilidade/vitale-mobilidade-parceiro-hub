import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { newsletterTestDb } from "@/test/helpers/newsletter-db";
const { createClient, notify } = vi.hoisted(() => ({
  createClient: vi.fn(),
  notify: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient }));
vi.mock("./newsletter-alert.server", () => ({ notifyNewsletterError: notify }));
import { resendNewsletterWebhook } from "./newsletter-webhook.server";
const secret =
  "whsec_" + Buffer.from("synthetic-complaint-test-secret").toString("base64");
function request(type: string, data: Record<string, unknown> = {}) {
  const raw = JSON.stringify({
    type,
    created_at: new Date().toISOString(),
    data: {
      from: "Vitale <news@example.invalid>",
      broadcast_id: "broadcast",
      email_id: "receipt",
      to: ["recipient@example.invalid"],
      ...data,
    },
  });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", Buffer.from(secret.slice(6), "base64"))
    .update(`event.${timestamp}.${raw}`)
    .digest("base64");
  return new Request("https://example.invalid/webhook", {
    method: "POST",
    headers: {
      "svix-id": "event",
      "svix-timestamp": timestamp,
      "svix-signature": `v1,${signature}`,
    },
    body: raw,
  });
}
function fixture() {
  const f = newsletterTestDb({
    newsletter_settings: [
      { singleton: true, enabled: true, from_email: "news@example.invalid" },
    ],
    newsletter_campaigns: [
      { id: "campaign", resend_id: "broadcast", edition_day: "2026-12-04" },
    ],
  });
  f.db.rpc = vi.fn().mockResolvedValue({ data: true, error: null });
  createClient.mockReturnValue(f.db);
  return f;
}
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("RESEND_WEBHOOK_SECRET", secret);
  vi.stubEnv("SUPABASE_URL", "https://example.invalid");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "synthetic");
  notify.mockResolvedValue(true);
});
afterEach(() => vi.unstubAllEnvs());
describe("newsletter problem notifications", () => {
  it.each([
    ["email.complained", "newsletter_spam_complaint_contact_suppressed"],
    ["email.bounced", "newsletter_recipient_bounced"],
    ["email.failed", "newsletter_recipient_failed"],
  ])(
    "records %s before notifying without changing settings",
    async (type, code) => {
      const f = fixture();
      const response = await resendNewsletterWebhook(request(type));
      expect(response.status).toBe(200);
      expect(f.db.rpc).toHaveBeenCalledWith(
        "newsletter_record_event",
        expect.objectContaining({
          p_type: type,
          p_emails: ["recipient@example.invalid"],
        }),
      );
      expect(notify).toHaveBeenCalledWith(f.db, "2026-12-04", code);
      expect(f.db.rpc.mock.invocationCallOrder[0]).toBeLessThan(
        notify.mock.invocationCallOrder[0],
      );
      expect(f.writes).toHaveLength(0);
    },
  );
  it("retries the notification on stored-event replay, retaining HTTP failure until accepted", async () => {
    const f = fixture();
    f.db.rpc.mockResolvedValue({ data: false, error: null });
    notify.mockResolvedValueOnce(false).mockResolvedValue(true);
    expect(
      (await resendNewsletterWebhook(request("email.complained"))).status,
    ).toBe(503);
    expect(
      (await resendNewsletterWebhook(request("email.complained"))).status,
    ).toBe(200);
    expect(notify).toHaveBeenCalledTimes(2);
  });
  it("does not notify normal deliveries, unrelated senders or unknown campaigns", async () => {
    const f = fixture();
    expect(
      (await resendNewsletterWebhook(request("email.delivered"))).status,
    ).toBe(200);
    expect(
      (
        await resendNewsletterWebhook(
          request("email.complained", { from: "other@example.invalid" }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await resendNewsletterWebhook(
          request("email.complained", { broadcast_id: "foreign" }),
        )
      ).status,
    ).toBe(200);
    expect(f.db.rpc).toHaveBeenCalledTimes(1);
    expect(notify).not.toHaveBeenCalled();
  });
  it("rejects unsigned requests before touching the database or sending alerts", async () => {
    const r = request("email.complained");
    r.headers.delete("svix-signature");
    expect((await resendNewsletterWebhook(r)).status).toBe(403);
    expect(createClient).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });
  it("keeps a failed receipt retryable and alerts the operator", async () => {
    const f = fixture();
    f.db.rpc.mockResolvedValue({ data: null, error: { code: "synthetic" } });
    expect(
      (await resendNewsletterWebhook(request("email.complained"))).status,
    ).toBe(503);
    expect(notify).toHaveBeenCalledWith(
      f.db,
      "2026-12-04",
      "newsletter_webhook_record_failed",
    );
  });
});
