import { describe, expect, it, vi } from "vitest";
import {
  youtubeTokenProvider,
  youtubeChannelTokenProvider,
  verifyYoutubeChannelAuthorization,
} from "./youtube-oauth.ts";
import {
  VITALE_ANALISA_YOUTUBE_CHANNEL,
  VITALE_YOUTUBE_CHANNEL,
} from "./youtube-transcript.ts";
const credentials = {
  clientId: "test-client",
  clientSecret: "test-secret",
  refreshToken: "test-refresh",
};
const success = () =>
  Response.json({
    access_token: "test-access",
    expires_in: 3600,
    token_type: "Bearer",
  });
describe("YouTube unattended authorization", () => {
  it("refreshes once for concurrent calls and renews before expiry", async () => {
    let time = 0;
    const request = vi.fn(async () => success());
    const token = youtubeTokenProvider(
      credentials,
      request as typeof fetch,
      () => time,
    );
    expect(await Promise.all([token(), token()])).toEqual([
      "test-access",
      "test-access",
    ]);
    expect(request).toHaveBeenCalledTimes(1);
    time = 3_541_000;
    await token();
    expect(request).toHaveBeenCalledTimes(2);
    const [url, options] = request.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://oauth2.googleapis.com/token");
    expect(options.redirect).toBe("error");
    expect((options.body as URLSearchParams).get("grant_type")).toBe(
      "refresh_token",
    );
  });
  it("requires reconnection for rejected grant without leaking provider body", async () => {
    const request = vi.fn(async () =>
      Response.json(
        { error: "invalid_grant", detail: "test-secret" },
        { status: 400 },
      ),
    );
    await expect(
      youtubeTokenProvider(credentials, request as typeof fetch)(),
    ).rejects.toMatchObject({
      code: "youtube_reconnect_required",
      retryable: false,
    });
  });
  it("permits retry after transient failure and clears pending request", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce(new Response("private detail", { status: 503 }))
      .mockResolvedValueOnce(success());
    const token = youtubeTokenProvider(credentials, request as typeof fetch);
    await expect(token()).rejects.toMatchObject({
      code: "youtube_oauth_unavailable",
      retryable: true,
    });
    expect(await token()).toBe("test-access");
  });
  it("rejects incomplete configuration without transmitting anything", async () => {
    const request = vi.fn();
    await expect(
      youtubeTokenProvider(
        { ...credentials, refreshToken: "" },
        request as typeof fetch,
      )(),
    ).rejects.toMatchObject({ code: "youtube_oauth_not_configured" });
    expect(request).not.toHaveBeenCalled();
  });
  it("rejects malformed successful responses without caching them", async () => {
    const request = vi.fn(async () =>
      Response.json({ access_token: "test-access", expires_in: "3600" }),
    );
    await expect(
      youtubeTokenProvider(credentials, request as typeof fetch)(),
    ).rejects.toMatchObject({ code: "youtube_oauth_invalid_response" });
  });
});

describe("independent channel authorization", () => {
  it("keeps refresh grants and cached tokens separate", async () => {
    const request = vi.fn(
      async (_url: string | URL | Request, init?: RequestInit) =>
        Response.json({
          access_token: (init?.body as URLSearchParams).get("refresh_token"),
          expires_in: 3600,
          token_type: "Bearer",
        }),
    );
    const token = youtubeChannelTokenProvider(
      {
        primary: credentials,
        analisa: { ...credentials, refreshToken: "analisa-refresh" },
      },
      request,
    );
    expect(await token(VITALE_YOUTUBE_CHANNEL)).toBe("test-refresh");
    expect(await token(VITALE_ANALISA_YOUTUBE_CHANNEL)).toBe("analisa-refresh");
    expect(await token(VITALE_YOUTUBE_CHANNEL)).toBe("test-refresh");
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("leaves primary operational when Analisa has no grant", async () => {
    const request = vi.fn(async () => success());
    const token = youtubeChannelTokenProvider(
      { primary: credentials, analisa: { ...credentials, refreshToken: "" } },
      request,
    );
    await expect(token(VITALE_ANALISA_YOUTUBE_CHANNEL)).rejects.toMatchObject({
      code: "youtube_analisa_authorization_required",
    });
    expect(request).not.toHaveBeenCalled();
    expect(await token(VITALE_YOUTUBE_CHANNEL)).toBe("test-access");
  });
  it("reports a revoked Analisa grant without falling back or leaking provider detail", async () => {
    const request = vi.fn(
      async () => new Response("private-provider-token", { status: 400 }),
    );
    const token = youtubeChannelTokenProvider(
      { primary: credentials, analisa: credentials },
      request,
    );
    await expect(token(VITALE_ANALISA_YOUTUBE_CHANNEL)).rejects.toMatchObject({
      code: "youtube_analisa_reconnect_required",
      retryable: false,
    });
    expect(request).toHaveBeenCalledTimes(1);
    await expect(token("third-party")).rejects.toMatchObject({
      code: "video_outside_authorized_channel",
    });
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("verifies the exact channel selected in Google consent", async () => {
    const request = vi.fn(async (_url: string | URL | Request) =>
      Response.json({ items: [{ id: VITALE_ANALISA_YOUTUBE_CHANNEL }] }),
    );
    await verifyYoutubeChannelAuthorization(
      "private-token",
      VITALE_ANALISA_YOUTUBE_CHANNEL,
      request,
    );
    expect(request.mock.calls[0][0]).toBe(
      "https://www.googleapis.com/youtube/v3/channels?part=id&mine=true",
    );
    await expect(
      verifyYoutubeChannelAuthorization(
        "private-token",
        VITALE_YOUTUBE_CHANNEL,
        request,
      ),
    ).rejects.toMatchObject({ code: "youtube_channel_mismatch" });
  });
  it("does not accept empty, unavailable or unapproved channel verification", async () => {
    const request = vi.fn(
      async () => new Response("private-provider-token", { status: 403 }),
    );
    await expect(
      verifyYoutubeChannelAuthorization(
        "private-token",
        VITALE_ANALISA_YOUTUBE_CHANNEL,
        request,
      ),
    ).rejects.toMatchObject({ code: "youtube_channel_verification_failed" });
    await expect(
      verifyYoutubeChannelAuthorization(
        "private-token",
        "third-party",
        request,
      ),
    ).rejects.toMatchObject({ code: "video_outside_authorized_channel" });
    expect(request).toHaveBeenCalledTimes(1);
  });
});
