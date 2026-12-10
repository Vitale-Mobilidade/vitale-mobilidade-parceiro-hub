/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi } from "vitest";
import { createHash } from "node:crypto";
import {
  issueMemberTemporaryPassword,
  memberTemporaryPassword,
  memberTemporaryLogin,
} from "./member-temporary-password.server";
import {
  newMemberPasswordSchema,
  memberPasswordChecks,
} from "./member-password-policy";
const userId = "00000000-0000-4000-8000-000000000001";
const actorId = "00000000-0000-4000-8000-000000000002";
function harness(
  options: {
    claimError?: string;
    authFail?: boolean;
    revokeFail?: boolean;
    finishFail?: boolean;
    prepared?: boolean;
    anonymous?: boolean;
    lookupFail?: boolean;
  } = {},
) {
  const updateUserById = vi.fn().mockResolvedValue({
    error: options.authFail ? { message: "private-provider-failure" } : null,
  });
  const generateLink = vi.fn().mockResolvedValue({
    data: {
      user: { id: userId },
      properties: {
        hashed_token: "c".repeat(56),
        verification_type: "recovery",
      },
    },
    error: options.authFail ? { message: "private-provider-failure" } : null,
  });
  const verifyOtp = vi.fn().mockResolvedValue({
    data: {
      session: {
        access_token: "access",
        refresh_token: "refresh",
        user: { id: userId, email: "invited@example.invalid" },
      },
    },
    error: null,
  });
  const signOut = vi.fn().mockResolvedValue({
    error: options.revokeFail ? { message: "private-provider-failure" } : null,
  });
  const getUser = vi.fn().mockResolvedValue({
    data: { user: { id: userId, is_anonymous: options.anonymous } },
    error: options.lookupFail ? {} : null,
  });
  const rpc = vi.fn(
    async (
      _name: string,
      args: any,
    ): Promise<{ data: any; error: { message: string } | null }> => {
      if (args.p_action === "resolve")
        return { data: { userId, tokenHash: "c".repeat(56) }, error: null };
      if (_name === "member_temporary_access_session")
        return { data: true, error: null };
      const action = args.p_action;
      if (action === "claim" && options.claimError)
        return { data: null, error: { message: options.claimError } };
      if (action === "complete" && options.finishFail)
        return { data: null, error: { message: "private-provider-failure" } };
      return {
        data:
          action === "status"
            ? { required: true, canChange: true }
            : action === "prepare"
              ? { prepared: options.prepared ?? true }
              : { ok: true },
        error: null,
      };
    },
  );
  const db = {
    auth: {
      getUser,
      admin: { updateUserById, signOut, generateLink },
      verifyOtp,
    },
    rpc,
  } as any;
  const request = (
    body: unknown = {
      password: "minha-senha-nova-123",
      confirmation: "minha-senha-nova-123",
    },
    method = "POST",
  ) =>
    new Request("https://vitale.invalid/api/member/temporary-password", {
      method,
      headers: { authorization: "Bearer fake.token.signature" },
      ...(method === "GET" ? {} : { body: JSON.stringify(body) }),
    });
  return {
    db,
    rpc,
    updateUserById,
    signOut,
    request,
    getUser,
    generateLink,
    verifyOtp,
  };
}
it("shares exact length and confirmation rules without silently trimming passwords", () => {
  expect(
    newMemberPasswordSchema.safeParse({
      password: "x".repeat(12),
      confirmation: "x".repeat(12),
    }).success,
  ).toBe(true);
  expect(
    newMemberPasswordSchema.safeParse({
      password: "x".repeat(128),
      confirmation: "x".repeat(128),
    }).success,
  ).toBe(true);
  for (const n of [0, 11, 129])
    expect(
      newMemberPasswordSchema.safeParse({
        password: "x".repeat(n),
        confirmation: "x".repeat(n),
      }).success,
    ).toBe(false);
  expect(
    newMemberPasswordSchema.safeParse({
      password: "uma senha boa 123",
      confirmation: "uma senha boa 123 ",
    }).success,
  ).toBe(false);
  expect(
    memberPasswordChecks("uma senha boa 123", "diferente").confirmation,
  ).toBe(false);
});
it("requires verified authentication before using the private state RPC", async () => {
  const h = harness();
  const response = await memberTemporaryPassword(
    new Request("https://vitale.invalid", { method: "POST" }),
    () => h.db,
  );
  expect(response.status).toBe(401);
  expect(h.rpc).not.toHaveBeenCalled();
  for (const options of [{ anonymous: true }, { lookupFail: true }]) {
    const x = harness(options);
    expect(
      (await memberTemporaryPassword(x.request(), () => x.db)).status,
    ).toBe(401);
    expect(x.rpc).not.toHaveBeenCalled();
  }
});
it("checks canonical state for the authenticated user only and returns no secret", async () => {
  const h = harness();
  const response = await memberTemporaryPassword(
    h.request(undefined, "GET"),
    () => h.db,
  );
  expect(await response.json()).toEqual({ required: true, canChange: true });
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect(h.rpc).toHaveBeenCalledWith("member_temporary_access_manage", {
    p_action: "status",
    p_actor: userId,
    p_payload: {},
  });
});
it.each([
  { password: "short", confirmation: "short" },
  { password: "uma-senha-grande-123", confirmation: "outra-senha-grande-123" },
  {
    password: "uma-senha-grande-123",
    confirmation: "uma-senha-grande-123",
    userId: actorId,
  },
  { password: "x".repeat(129), confirmation: "x".repeat(129) },
])(
  "rejects invalid or spoofed payload before reserving a change",
  async (input) => {
    const h = harness();
    expect(
      (await memberTemporaryPassword(h.request(input), () => h.db)).status,
    ).toBe(400);
    expect(h.rpc).not.toHaveBeenCalled();
    expect(h.updateUserById).not.toHaveBeenCalled();
  },
);
it("claims once, changes through Auth, revokes sessions, then unblocks; response has no credential", async () => {
  const h = harness();
  const response = await memberTemporaryPassword(h.request(), () => h.db);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    changed: true,
    signInRequired: true,
  });
  expect(h.updateUserById).toHaveBeenCalledWith(userId, {
    password: "minha-senha-nova-123",
  });
  expect(h.signOut).not.toHaveBeenCalled();
  const actions = h.rpc.mock.calls.map(([, a]) => a.p_action);
  expect(actions).toEqual(["claim", "complete"]);
  expect(h.rpc.mock.calls[0][1].p_payload.digest).toBe(
    createHash("sha256").update("minha-senha-nova-123").digest("hex"),
  );
  expect(h.rpc.mock.invocationCallOrder[1]).toBeGreaterThan(
    h.updateUserById.mock.invocationCallOrder[0],
  );
});
it.each(["temporary_password_reuse", "access_reconcile_required"])(
  "does not change Auth when the database refuses %s",
  async (claimError) => {
    const h = harness({ claimError });
    const r = await memberTemporaryPassword(h.request(), () => h.db);
    expect(r.status).toBe(409);
    expect(h.updateUserById).not.toHaveBeenCalled();
    expect(h.signOut).not.toHaveBeenCalled();
  },
);
it.each([{ authFail: true }, { finishFail: true }])(
  "keeps uncertain operations blocked without replay or provider details: %j",
  async (options) => {
    const h = harness(options);
    const r = await memberTemporaryPassword(h.request(), () => h.db);
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ error: "access_reconcile_required" });
    expect(h.rpc.mock.calls.at(-1)?.[1].p_action).toBe("uncertain");
    expect(h.updateUserById).toHaveBeenCalledTimes(1);
  },
);
describe("operator-only issuance", () => {
  const input = {
    actorId,
    userId,
    email: "invited@example.invalid",
    requestId: "00000000-0000-4000-8000-000000000003",
  };
  it("uses high entropy, reserves the private digest first, uses official Auth and sends no email", async () => {
    const h = harness();
    const result = await issueMemberTemporaryPassword(input, h.db);
    expect(result.password).toMatch(/^[a-zA-Z0-9_-]{43}$/);
    expect(h.updateUserById).not.toHaveBeenCalled();
    expect(h.generateLink).toHaveBeenCalledWith({
      type: "recovery",
      email: input.email,
      options: { redirectTo: "https://vitalemobilidade.com/conta?modo=senha" },
    });
    expect(h.rpc.mock.calls.map(([, a]) => a.p_action)).toEqual([
      "prepare",
      "issued",
    ]);
    expect(h.rpc.mock.calls[1][1].p_payload.digest).toBe(
      createHash("sha256").update(result.password).digest("hex"),
    );
    expect(JSON.stringify(h.rpc.mock.calls)).not.toContain(result.password);
  });
  it("never emits or rotates a second credential when a reservation already exists", async () => {
    const h = harness({ prepared: false });
    await expect(issueMemberTemporaryPassword(input, h.db)).rejects.toThrow(
      "reconcile_required",
    );
    expect(h.updateUserById).not.toHaveBeenCalled();
  });
  it("preserves uncertainty if Auth returns failure, without leaking provider details", async () => {
    const h = harness({ authFail: true });
    await expect(issueMemberTemporaryPassword(input, h.db)).rejects.toThrow(
      "reconcile_required",
    );
    expect(h.rpc.mock.calls.at(-1)?.[1].p_action).toBe("uncertain");
  });
});

it("exchanges only the exact temporary credential for the existing Auth session, without sending mail", async () => {
  const h = harness();
  const password = "a".repeat(43);
  const response = await memberTemporaryLogin(
    new Request("https://vitale.invalid", {
      method: "POST",
      body: JSON.stringify({ email: "invited@example.invalid", password }),
    }),
    () => h.db,
  );
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    access_token: "access",
    refresh_token: "refresh",
  });
  expect(h.verifyOtp).toHaveBeenCalledWith({
    type: "recovery",
    token_hash: "c".repeat(56),
  });
  expect(h.updateUserById).not.toHaveBeenCalled();
  expect(h.generateLink).not.toHaveBeenCalled();
});
it("refuses a wrong recipient or consumed credential without another token generation", async () => {
  const h = harness();
  h.rpc.mockResolvedValue({ data: null, error: null });
  const password = "a".repeat(43);
  const r = await memberTemporaryLogin(
    new Request("https://vitale.invalid", {
      method: "POST",
      body: JSON.stringify({ email: "wrong@example.invalid", password }),
    }),
    () => h.db,
  );
  expect(r.status).toBe(401);
  expect(h.verifyOtp).not.toHaveBeenCalled();
  expect(h.generateLink).not.toHaveBeenCalled();
});

it("keeps the form editable after a definitive provider password-strength rejection", async () => {
  const h = harness();
  h.updateUserById.mockResolvedValueOnce({
    error: { message: "weak", code: "weak_password" } as any,
  });
  const response = await memberTemporaryPassword(h.request(), () => h.db);
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: "invalid_password" });
  expect(h.rpc.mock.calls.map(([, a]) => a.p_action)).toEqual([
    "claim",
    "retry",
  ]);
});
