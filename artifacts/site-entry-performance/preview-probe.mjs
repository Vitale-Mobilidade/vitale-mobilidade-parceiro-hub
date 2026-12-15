import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { Readable } from "node:stream";
const root = process.argv[2];
const delay = Number(process.env.PROBE_DELAY_MS ?? 1200);
const fail = process.env.PROBE_FAIL === "true";
for (const line of readFileSync(join(root, ".env"), "utf8").split("\n")) {
  const i = line.indexOf("=");
  if (i > 0)
    process.env[line.slice(0, i)] = line
      .slice(i + 1)
      .trim()
      .replace(/^['"]|['"]$/g, "");
}
const calls = {};
globalThis.fetch = async (input, init) => {
  const u = String(input);
  if (!u.includes("/rest/v1/rpc/"))
    throw new Error("Network blocked in local probe");
  const rpc = u.split("/").pop();
  calls[rpc] = (calls[rpc] ?? 0) + 1;
  await new Promise((resolve, reject) => {
    const t = setTimeout(resolve, delay);
    init?.signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
  if (fail) return new Response(null, { status: 503 });
  const fixture = {
    public_video_catalog: [
      {
        videoId: "testvideo01",
        title: "Vídeo SSR de teste",
        date: "2026-12-15",
        url: "https://www.youtube.com/watch?v=testvideo01",
        thumbnail: "https://i.ytimg.com/vi/testvideo01/hqdefault.jpg",
        bikeIds: ["v9_max"],
        unmatched: [],
      },
    ],
    get_price_tracker_catalog: [
      {
        id: "v9_max",
        name: "Bike SSR de teste",
        hasCurrentOffer: true,
        currentPrice: 6000,
        link: "https://meli.la/FixtureOnly",
        observations: 2,
        daily: [],
        minObserved: 6000,
        maxObserved: 6000,
      },
    ],
    get_radar_offer_click_ranks_30d: [{ bike_id: "v9_max", relevance_rank: 1 }],
    get_published_editorial_index: [
      {
        id: "test-article",
        slug: "artigo-ssr-teste",
        title: "Artigo SSR de teste",
        summary: "Resumo para teste local",
        ogImageUrl: null,
        publishedAt: "2026-12-15T00:00:00Z",
        primaryBikeId: "v9_max",
        relatedBikeIds: [],
      },
    ],
    get_bikes_public_catalog: [
      {
        bikeId: "v9_max",
        slug: "v9-max",
        name: "Bike SSR de teste",
        price: 6000,
        link: "https://meli.la/FixtureOnly",
      },
    ],
    member_bike_listings_public: { items: [], total: 0 },
  };
  return Response.json(fixture[rpc] ?? []);
};
const { default: worker } = await import(
  pathToFileURL(join(root, ".output/server/index.mjs"))
);
createServer(async (req, res) => {
  try {
    if (req.url === "/__probe/calls") {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(calls));
      return;
    }
    const file = join(
      root,
      ".output/public",
      decodeURIComponent(req.url.split("?")[0]),
    );
    if (
      file.startsWith(join(root, ".output/public") + "/") &&
      existsSync(file) &&
      !req.url.endsWith("/")
    ) {
      res.setHeader(
        "Content-Type",
        file.endsWith(".js")
          ? "application/javascript"
          : file.endsWith(".css")
            ? "text/css"
            : file.endsWith(".avif")
              ? "image/avif"
              : file.endsWith(".webp")
                ? "image/webp"
                : "application/octet-stream",
      );
      res.end(readFileSync(file));
      return;
    }
    const request = new Request("http://127.0.0.1:4178" + req.url, {
      headers: req.headers,
      method: req.method,
    });
    const result = await worker.fetch(request, {}, { waitUntil() {} });
    res.writeHead(result.status, Object.fromEntries(result.headers));
    if (result.body) Readable.fromWeb(result.body).pipe(res);
    else res.end();
  } catch (e) {
    console.error(e);
    res.writeHead(500);
    res.end("local probe error");
  }
}).listen(4178, "127.0.0.1", () =>
  console.log("Local isolated SSR probe, delay=" + delay + " fail=" + fail),
);
