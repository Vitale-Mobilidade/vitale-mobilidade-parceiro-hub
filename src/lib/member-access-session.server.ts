import type { SupabaseClient } from "@supabase/supabase-js";
import { verifiedMemberSessionId } from "../../supabase/functions/_shared/member-session-id";

/** Call only after getUser(token) has authenticated this exact bearer. */
export async function memberAccessSessionAllowed(
  db: SupabaseClient,
  userId: string,
  token: string,
) {
  const checked = await db.rpc("member_temporary_access_session", {
    p_actor: userId,
    p_session: verifiedMemberSessionId(token),
  });
  return !checked.error && checked.data === true;
}
