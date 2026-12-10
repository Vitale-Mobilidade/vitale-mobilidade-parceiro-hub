import { useEffect, useState, type ReactNode, type FormEvent } from "react";
import { useMemberSession } from "@/hooks/use-member-session";
import { supabase } from "@/integrations/supabase/client";
import {
  memberPasswordChecks,
  newMemberPasswordSchema,
} from "@/lib/member-password-policy";

const button =
  "min-h-11 rounded-lg bg-ink px-5 py-3 font-bold text-white disabled:opacity-50";
const field = "mt-1 w-full rounded-lg border border-line bg-white p-3 text-ink";

async function accessRequest(
  token: string,
  password?: string,
  confirmation?: string,
) {
  const response = await fetch("/api/member/temporary-password", {
    method: password === undefined ? "GET" : "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(password === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(password === undefined
      ? {}
      : { body: JSON.stringify({ password, confirmation }) }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  const body = await response.json();
  if (!response.ok)
    throw new Error(
      typeof body.error === "string" ? body.error : "access_unavailable",
    );
  return body;
}

/** Check canonical server state, including a login through the existing email link. */
export function MemberPasswordGate({ children }: { children: ReactNode }) {
  const { session, loading } = useMemberSession();
  const token = session?.access_token;
  const [status, setStatus] = useState<{
    token: string;
    required: boolean;
    canChange: boolean;
  }>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!token) return;
    let active = true;
    setFailed(false);
    void accessRequest(token)
      .then(async (data) => {
        if (data.signInRequired === true) {
          const logout = await supabase.auth.signOut({ scope: "local" });
          if (logout.error) throw new Error("signout_required");
          return;
        }
        if (
          typeof data.required !== "boolean" ||
          typeof data.canChange !== "boolean"
        )
          throw new Error("invalid_status");
        if (active)
          setStatus({
            token,
            required: data.required,
            canChange: data.canChange,
          });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [token, retry]);
  if (loading) return <p role="status">Conferindo seu acesso…</p>;
  if (!token)
    return (
      <>
        {saved && (
          <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-4">
            Senha pessoal criada. Entre com seu e-mail e a nova senha para
            continuar.
          </p>
        )}
        {children}
      </>
    );
  if (failed)
    return (
      <section>
        <p role="alert">Não foi possível conferir seu acesso.</p>
        <button
          className={`${button} mt-4`}
          onClick={() => {
            setStatus(undefined);
            setRetry((n) => n + 1);
          }}
        >
          Tentar novamente
        </button>
      </section>
    );
  if (!status || status.token !== token)
    return <p role="status">Conferindo seu acesso…</p>;
  if (!status.required) return <>{children}</>;
  if (!status.canChange)
    return (
      <section>
        <h1 className="text-3xl font-bold">Acesso em conferência</h1>
        <p role="alert" className="mt-4">
          Precisamos conferir o resultado da definição de senha. Entre em
          contato com quem enviou seu acesso. Não repita a troca agora.
        </p>
      </section>
    );
  return (
    <TemporaryPasswordForm
      token={token}
      email={session.user.email ?? ""}
      onSaved={() => setSaved(true)}
    />
  );
}

export function TemporaryPasswordForm({
  token,
  email,
  onSaved,
}: {
  token: string;
  email: string;
  onSaved: () => void;
}) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [changed, setChanged] = useState(false);
  const checks = memberPasswordChecks(password, confirmation);
  const valid = newMemberPasswordSchema.safeParse({
    password,
    confirmation,
  }).success;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || busy || uncertain || changed) return;
    setBusy(true);
    setError("");
    try {
      const result = await accessRequest(token, password, confirmation);
      if (result.changed !== true || result.signInRequired !== true)
        throw new Error("invalid_result");
      setPassword("");
      setConfirmation("");
      setChanged(true);
      onSaved();
      // The server already revoked the temporary-password refresh sessions.
      const signedOut = await supabase.auth.signOut({ scope: "local" });
      if (signedOut.error)
        setError(
          "Senha salva. Feche esta sessão e entre novamente com a nova senha.",
        );
    } catch (failure) {
      const code =
        failure instanceof Error ? failure.message : "access_unavailable";
      if (code === "temporary_password_reuse")
        setError("Escolha uma senha diferente da senha temporária recebida.");
      else if (code === "invalid_password")
        setError(
          "Use de 12 a 128 caracteres e repita a mesma senha nos dois campos.",
        );
      else {
        setUncertain(true);
        setPassword("");
        setConfirmation("");
        setError(
          "Não conseguimos confirmar o resultado da troca. Entre em contato com quem enviou seu acesso antes de tentar novamente.",
        );
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="rounded-2xl border border-line bg-white p-5 sm:p-8"
      data-heatmap-private
    >
      <h1 className="text-3xl font-bold text-ink">Crie sua senha pessoal</h1>
      <p className="mt-4">
        Antes de continuar, substitua a senha temporária por uma senha que só
        você conheça.
      </p>
      <p className="mt-2 break-all text-sm">{email}</p>
      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-red-900">
          {error}
        </p>
      )}
      {changed ? (
        <p role="status" className="mt-4">
          Senha salva. Entre novamente com a nova senha.
        </p>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="permanent-password" className="font-semibold">
              Nova senha
            </label>
            <input
              id="permanent-password"
              className={field}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError("");
              }}
              minLength={12}
              maxLength={128}
              required
              disabled={busy || uncertain}
              aria-describedby="permanent-password-rules"
            />
          </div>
          <div>
            <label
              htmlFor="permanent-password-confirmation"
              className="font-semibold"
            >
              Confirme a nova senha
            </label>
            <input
              id="permanent-password-confirmation"
              className={field}
              type="password"
              autoComplete="new-password"
              value={confirmation}
              onChange={(e) => {
                setConfirmation(e.target.value);
                setError("");
              }}
              minLength={12}
              maxLength={128}
              required
              disabled={busy || uncertain}
              aria-describedby="permanent-password-rules"
              aria-invalid={confirmation.length > 0 && !checks.confirmation}
            />
          </div>
          <ul
            id="permanent-password-rules"
            className="space-y-1 text-sm"
            aria-live="polite"
          >
            <li>{checks.minimum ? "✓" : "○"} Pelo menos 12 caracteres.</li>
            <li>
              {checks.maximum ? "✓" : "○"} No máximo 128 caracteres (
              {password.length}/128).
            </li>
            <li>
              {checks.confirmation ? "✓" : "○"} As duas senhas devem ser iguais.
            </li>
            <li>Escolha uma senha diferente da temporária.</li>
          </ul>
          <button
            className={button}
            disabled={!valid || busy || uncertain}
            type="submit"
          >
            {busy ? "Salvando senha…" : "Salvar minha senha"}
          </button>
        </form>
      )}
    </section>
  );
}
