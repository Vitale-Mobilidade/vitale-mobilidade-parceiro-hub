import { createClient } from "@supabase/supabase-js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import { newMemberPasswordSchema } from "./member-password-policy";
import { memberAccessSessionAllowed } from "./member-access-session.server";

const headers = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};
const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers });
function database() {
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("database_not_configured");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
type Db = ReturnType<typeof database>;
const digest = (password: string) =>
  createHash("sha256").update(password, "utf8").digest("hex");

/** Operator-only helper. No public issuance route, email delivery, or credential logging. */
export async function issueMemberTemporaryPassword(
  input: {
    actorId: string;
    userId: string;
    email: string;
    requestId: string;
  },
  db: Db = database(),
) {
  const parsed = z
    .object({
      actorId: z.string().uuid(),
      userId: z.string().uuid(),
      email: z.string().email().max(254),
      requestId: z.string().uuid(),
    })
    .strict()
    .parse(input);
  const call = (action: string, extra: Record<string, unknown> = {}) =>
    db.rpc("member_temporary_access_manage", {
      p_action: action,
      p_actor: parsed.actorId,
      p_payload: {
        userId: parsed.userId,
        email: parsed.email,
        requestId: parsed.requestId,
        ...extra,
      },
    });
  const prepared = await call("prepare");
  if (prepared.error) throw new Error("temporary_access_not_issued");
  // A lost response must never generate another password on a retry of this request.
  if (prepared.data?.prepared !== true)
    throw new Error("temporary_access_reconcile_required");
  try {
    // Generate a distinct, expiring recovery credential WITHOUT delivering mail
    // or replacing the password/confirmation token of the existing invitation.
    const generated = await db.auth.admin.generateLink({
      type: "recovery",
      email: parsed.email,
      options: { redirectTo: "https://vitalemobilidade.com/conta?modo=senha" },
    });
    const hash = generated.data?.properties?.hashed_token;
    if (
      generated.error ||
      generated.data?.user?.id !== parsed.userId ||
      generated.data?.properties?.verification_type !== "recovery" ||
      typeof hash !== "string" ||
      !/^(?:[a-f0-9]{56}|[a-f0-9]{64})$/.test(hash)
    )
      throw new Error("credential_generation_failed");
    const password = randomBytes(32).toString("base64url");
    const finished = await call("issued", {
      digest: digest(password),
      tokenDigest: digest(hash),
    });
    if (finished.error) throw new Error("issue_result_uncertain");
    return {
      password,
      email: parsed.email,
      loginUrl:
        "https://vitalemobilidade.com/conta?retorno=%2Fconta%2Fanuncios",
    };
  } catch {
    await Promise.resolve(call("uncertain")).catch(() => undefined);
    // Never include provider errors, password, request data or tokens.
    throw new Error("temporary_access_reconcile_required");
  }
}

export async function memberTemporaryPassword(
  request: Request,
  factory = database,
) {
  if (!["GET", "POST"].includes(request.method))
    return reply({ error: "method_not_allowed" }, 405);
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer ([A-Za-z0-9_.-]{1,4000})$/)?.[1];
  if (!token) return reply({ error: "unauthorized" }, 401);
  try {
    const db = factory();
    const auth = await db.auth.getUser(token);
    if (auth.error || !auth.data.user || auth.data.user.is_anonymous)
      return reply({ error: "unauthorized" }, 401);
    const actor = auth.data.user.id;
    const call = (action: string, payload: Record<string, unknown> = {}) =>
      db.rpc("member_temporary_access_manage", {
        p_action: action,
        p_actor: actor,
        p_payload: payload,
      });
    if (request.method === "GET") {
      const status = await call("status");
      if (status.error) return reply({ error: "access_unavailable" }, 503);
      if (
        status.data?.required === false &&
        !(await memberAccessSessionAllowed(db, actor, token))
      )
        return reply({
          required: false,
          canChange: false,
          signInRequired: true,
        });
      return reply(status.data);
    }
    const raw = await request.text();
    if (raw.length > 1800) return reply({ error: "invalid_password" }, 400);
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return reply({ error: "invalid_password" }, 400);
    }
    const input = newMemberPasswordSchema.safeParse(body);
    if (!input.success) return reply({ error: "invalid_password" }, 400);
    const attempt = randomUUID();
    const claimed = await call("claim", {
      attempt,
      digest: digest(input.data.password),
    });
    if (claimed.error) {
      return reply(
        {
          error:
            claimed.error.message === "temporary_password_reuse"
              ? "temporary_password_reuse"
              : "access_reconcile_required",
        },
        409,
      );
    }
    try {
      const changed = await db.auth.admin.updateUserById(actor, {
        password: input.data.password,
      });
      if (changed.error) {
        if (
          ["weak_password", "same_password"].includes(changed.error.code ?? "")
        ) {
          const released = await call("retry", { attempt });
          if (!released.error) return reply({ error: "invalid_password" }, 400);
        }
        throw new Error("auth_update_failed");
      }
      // The official password update revokes refresh sessions atomically. The
      // database additionally fences old JWTs by their session creation time.
      const completed = await call("complete", { attempt });
      if (completed.error) throw new Error("completion_uncertain");
      return reply({ changed: true, signInRequired: true });
    } catch {
      await Promise.resolve(call("uncertain", { attempt })).catch(
        () => undefined,
      );
      return reply({ error: "access_reconcile_required" }, 503);
    }
  } catch {
    return reply({ error: "access_unavailable" }, 503);
  }
}

/** Public exchange of a high-entropy, single-use Auth recovery credential. No mail. */
export async function memberTemporaryLogin(
  request: Request,
  factory = database,
) {
  if (request.method !== "POST")
    return reply({ error: "method_not_allowed" }, 405);
  try {
    const raw = await request.text();
    if (raw.length > 1200) return reply({ error: "invalid_access" }, 401);
    const input = z
      .object({
        email: z.string().trim().toLowerCase().email().max(254),
        password: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
      })
      .strict()
      .safeParse(JSON.parse(raw));
    if (!input.success) return reply({ error: "invalid_access" }, 401);
    const db = factory();
    const resolved = await db.rpc("member_temporary_access_manage", {
      p_action: "resolve",
      p_actor: null,
      p_payload: {
        email: input.data.email,
        digest: digest(input.data.password),
      },
    });
    if (
      resolved.error ||
      typeof resolved.data?.userId !== "string" ||
      typeof resolved.data?.tokenHash !== "string"
    )
      return reply({ error: "invalid_access" }, 401);
    // Isolate verification from the service client: verifyOtp changes its client's
    // Auth session. The application still uses its one existing session store.
    const login = await factory().auth.verifyOtp({
      type: "recovery",
      token_hash: resolved.data.tokenHash,
    });
    const session = login.data.session;
    if (
      login.error ||
      !session ||
      session.user.id !== resolved.data.userId ||
      session.user.email?.toLowerCase() !== input.data.email
    )
      return reply({ error: "invalid_access" }, 401);
    return reply({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    });
  } catch {
    return reply({ error: "invalid_access" }, 401);
  }
}
