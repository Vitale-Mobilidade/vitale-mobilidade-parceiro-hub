/** Server-only OAuth refresh. Never log the credentials or provider response. */
import {
  isAuthorizedYoutubeChannel,
  VITALE_ANALISA_YOUTUBE_CHANNEL,
  VITALE_YOUTUBE_CHANNEL,
} from "./youtube-transcript.ts";
export class YoutubeAuthorizationError extends Error {
  readonly retryable: boolean;
  readonly code: string;
  constructor(code: string, retryable = false) {
    super(code);
    this.code = code;
    this.retryable = retryable;
  }
}

/** Confirm the channel selected in Google's consent screen before persisting credentials. */
export async function verifyYoutubeChannelAuthorization(
  accessToken: string,
  expectedChannelId: string,
  request: typeof fetch = fetch,
): Promise<void> {
  if (!isAuthorizedYoutubeChannel(expectedChannelId))
    throw new YoutubeAuthorizationError("video_outside_authorized_channel");
  if (!accessToken)
    throw new YoutubeAuthorizationError("youtube_authorization_required");
  const response = await request(
    "https://www.googleapis.com/youtube/v3/channels?part=id&mine=true",
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      redirect: "error",
      signal: AbortSignal.timeout(20_000),
    },
  );
  if (!response.ok)
    throw new YoutubeAuthorizationError("youtube_channel_verification_failed");
  const channels = await response.json();
  if (
    !Array.isArray(channels.items) ||
    !channels.items.some(
      (channel: { id?: string }) => channel.id === expectedChannelId,
    )
  )
    throw new YoutubeAuthorizationError("youtube_channel_mismatch");
}

type YoutubeCredentials = {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
};

/** Each channel has its own refresh/cache; never substitute the primary grant for Analisa. */
export function youtubeChannelTokenProvider(
  credentials: { primary: YoutubeCredentials; analisa: YoutubeCredentials },
  request: typeof fetch = fetch,
  now: () => number = Date.now,
): (channelId: string) => Promise<string> {
  const primary = youtubeTokenProvider(credentials.primary, request, now);
  const analisa = youtubeTokenProvider(credentials.analisa, request, now);
  return async (channelId) => {
    if (channelId === VITALE_YOUTUBE_CHANNEL) return primary();
    if (channelId !== VITALE_ANALISA_YOUTUBE_CHANNEL)
      throw new YoutubeAuthorizationError("video_outside_authorized_channel");
    if (Object.values(credentials.analisa).some((value) => !value.trim()))
      throw new YoutubeAuthorizationError(
        "youtube_analisa_authorization_required",
      );
    try {
      return await analisa();
    } catch (error) {
      if (
        error instanceof YoutubeAuthorizationError &&
        error.code === "youtube_reconnect_required"
      )
        throw new YoutubeAuthorizationError(
          "youtube_analisa_reconnect_required",
        );
      throw error;
    }
  };
}

export function youtubeTokenProvider(
  credentials: { clientId: string; clientSecret: string; refreshToken: string },
  request: typeof fetch = fetch,
  now: () => number = Date.now,
): () => Promise<string> {
  let cached: { token: string; expires: number } | null = null;
  let pending: Promise<string> | null = null;
  async function refresh(): Promise<string> {
    if (Object.values(credentials).some((value) => !value.trim()))
      throw new YoutubeAuthorizationError("youtube_oauth_not_configured");
    let response: Response;
    try {
      response = await request("https://oauth2.googleapis.com/token", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(20_000),
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "refresh_token",
          client_id: credentials.clientId,
          client_secret: credentials.clientSecret,
          refresh_token: credentials.refreshToken,
        }),
      });
    } catch {
      throw new YoutubeAuthorizationError("youtube_oauth_unavailable", true);
    }
    // Do not propagate provider bodies: they can contain tokens or credential details.
    if (!response.ok) {
      if (response.status === 400 || response.status === 401)
        throw new YoutubeAuthorizationError("youtube_reconnect_required");
      throw new YoutubeAuthorizationError(
        "youtube_oauth_unavailable",
        response.status === 429 || response.status >= 500,
      );
    }
    let body: Record<string, unknown>;
    try {
      body = await response.json();
    } catch {
      throw new YoutubeAuthorizationError("youtube_oauth_invalid_response");
    }
    if (
      typeof body.access_token !== "string" ||
      !body.access_token ||
      typeof body.expires_in !== "number" ||
      !Number.isFinite(body.expires_in) ||
      body.expires_in <= 60 ||
      typeof body.token_type !== "string" ||
      body.token_type.toLowerCase() !== "bearer"
    )
      throw new YoutubeAuthorizationError("youtube_oauth_invalid_response");
    cached = {
      token: body.access_token,
      expires: now() + (body.expires_in - 60) * 1000,
    };
    return cached.token;
  }
  return () => {
    if (cached && cached.expires > now()) return Promise.resolve(cached.token);
    if (!pending)
      pending = refresh().finally(() => {
        pending = null;
      });
    return pending;
  };
}
