import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { bioEntryRedirect } from "./lib/bio-source";
import { legacyRedirect } from "./lib/legacy-redirects";
import {
  legacyBikeRedirectResponse,
  legacyBikeSlug,
} from "./lib/legacy-bike-redirect";

type ServerEntry = {
  fetch: (
    request: Request,
    env: unknown,
    ctx: unknown,
  ) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(
  response: Response,
): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(
    consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`),
  );
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as {
      unhandled?: unknown;
      message?: unknown;
    };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

const RADAR_DOC_PATH = /^\/(?:acompanhamento|radar)(?:\/[^/]+)?\/?$/;

// Normalize unavailable documents without consuming the SSR body stream.
function applyPublicDocumentStatus(
  request: Request,
  response: Response,
): Response {
  if (response.status === 404) {
    const headers = new Headers(response.headers);
    headers.set("x-robots-tag", "noindex");
    return new Response(response.body, { status: 404, headers });
  }
  if (
    (request.method !== "GET" && request.method !== "HEAD") ||
    response.status !== 200
  )
    return response;
  const pathname = new URL(request.url).pathname;
  const radarUnavailable =
    response.headers.get("x-vitale-radar-unavailable") === "1" &&
    RADAR_DOC_PATH.test(pathname);
  const editorialUnavailable =
    response.headers.get("x-vitale-editorial-unavailable") === "1" &&
    /^\/conteudos(?:\/[^/]+)?\/?$/.test(pathname);
  if (!radarUnavailable && !editorialUnavailable) return response;
  if (!(response.headers.get("content-type") ?? "").includes("text/html"))
    return response;
  const headers = new Headers(response.headers);
  headers.delete("x-vitale-radar-unavailable");
  headers.delete("x-vitale-editorial-unavailable");
  return new Response(response.body, {
    status: 503,
    statusText: "Service Unavailable",
    headers,
  });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      // Cutover Etapa 9: redirect permanente real antes do SSR (rollback = remover este bloco).
      if (request.method === "GET" || request.method === "HEAD") {
        const url = new URL(request.url);
        const bioTarget = bioEntryRedirect(url, request.headers.get("referer"));
        if (bioTarget) {
          return new Response(null, {
            status: 302,
            headers: { location: bioTarget, "cache-control": "private, no-store", vary: "Referer" },
          });
        }
        if (/^\/grupodeofertas\/?$/.test(url.pathname)) {
          const { fetchOffersGroupDestination } = await import("./lib/offers-group-repository.server");
          return new Response(null, { status: 302, headers: {
            location: await fetchOffersGroupDestination(),
            "cache-control": "no-store",
            "x-robots-tag": "noindex, follow",
          } });
        }
        const target = legacyRedirect(url.pathname, url.search);
        if (target) {
          return new Response(null, {
            status: 301,
            headers: {
              location: target,
              "cache-control": "public, max-age=3600",
            },
          });
        }
        const slug = legacyBikeSlug(url.pathname);
        if (slug) {
          const { fetchBikeCatalogFromDb } =
            await import("./lib/bikes-repository.server");
          const catalog = await fetchBikeCatalogFromDb();
          return legacyBikeRedirectResponse(slug, url.search, catalog);
        }
      }
      const handler = await getServerEntry();
      const response = applyPublicDocumentStatus(
        request,
        await normalizeCatastrophicSsrResponse(await handler.fetch(request, env, ctx)),
      );
      if (/^\/links\/?$/.test(new URL(request.url).pathname)) {
        const headers = new Headers(response.headers);
        headers.append("vary", "Referer");
        return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
      }
      return response;
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
