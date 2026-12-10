import { supabase } from "@/integrations/supabase/client";
/** A temporary credential is accepted by Auth once; never store it separately. */
export async function tryMemberTemporaryLogin(email: string, password: string) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(password)) return false;
  try {
    const response = await fetch("/api/member/temporary-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return false;
    const session = await response.json();
    if (
      typeof session.access_token !== "string" ||
      typeof session.refresh_token !== "string"
    )
      return false;
    const result = await supabase.auth.setSession(session);
    return !result.error;
  } catch {
    return false;
  }
}
