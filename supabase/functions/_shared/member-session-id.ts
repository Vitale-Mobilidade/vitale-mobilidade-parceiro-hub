/** Decode only after Auth has verified the bearer JWT; never use this as authentication. */
export function verifiedMemberSessionId(token: string): string | null {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(
      atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, "=")),
    );
    return typeof claims.session_id === "string" &&
      /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
        claims.session_id,
      )
      ? claims.session_id
      : null;
  } catch {
    return null;
  }
}
