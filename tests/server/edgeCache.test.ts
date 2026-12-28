// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  BROWSER_CACHE_CONTROL,
  EDGE_TTL_SECONDS,
  browserHeaders,
  cacheKey,
  createEdgeCache,
  isCacheableRequest,
  isCacheableResponse,
  workerCache,
} from "../../server/utils/edgeCache";

/** A Cache API stand-in, keyed by request URL. */
function fakeCache() {
  const store = new Map<string, Response>();
  const cache = {
    async match(req: Request) {
      return store.get(req.url)?.clone();
    },
    async put(req: Request, res: Response) {
      store.set(req.url, res);
    },
  } as unknown as Cache;
  return { cache, store };
}

const url = "https://digitalseraph.com/work";
const html = () => new Headers({ "content-type": "text/html;charset=utf-8", "x-frame-options": "DENY" });

describe("createEdgeCache", () => {
  it("a hit from another build id is a miss", async () => {
    const { cache } = fakeCache();
    await createEdgeCache(cache, "a").put(url, "<p>a</p>", html());
    expect(await createEdgeCache(cache, "b").match(url)).toBeUndefined();
    expect(await createEdgeCache(cache, "a").match(url)).toBeDefined();
  });

  it("stores with s-maxage and serves with max-age=0", async () => {
    const { cache, store } = fakeCache();
    const edge = createEdgeCache(cache, "a");
    await edge.put(url, "<p>a</p>", html());

    const stored = store.get(cacheKey(url, "a").url);
    expect(stored?.headers.get("cache-control")).toBe(`public, s-maxage=${EDGE_TTL_SECONDS}`);

    const hit = await edge.match(url);
    expect(hit?.headers.get("cache-control")).toBe(BROWSER_CACHE_CONTROL);
    // The response headers (security headers included) survive the round trip.
    expect(hit?.headers.get("x-frame-options")).toBe("DENY");
    expect(hit?.headers.get("content-type")).toBe("text/html;charset=utf-8");
    expect(await hit?.text()).toBe("<p>a</p>");
  });

  it("is a no-op without a cache", async () => {
    const edge = createEdgeCache(undefined, "a");
    await expect(edge.put(url, "x", html())).resolves.toBeUndefined();
    expect(await edge.match(url)).toBeUndefined();
  });

  it("marks hits HIT and misses MISS", async () => {
    const { cache } = fakeCache();
    const edge = createEdgeCache(cache, "a");
    await edge.put(url, "x", html());
    expect((await edge.match(url))?.headers.get("x-edge-cache")).toBe("HIT");
    expect(browserHeaders("MISS")).toEqual({
      "cache-control": BROWSER_CACHE_CONTROL,
      "x-edge-cache": "MISS",
    });
  });
});

describe("cacheKey", () => {
  it("adds __build to the query", () => {
    expect(cacheKey("https://x.test/a?b=1", "abc").url).toBe("https://x.test/a?b=1&__build=abc");
  });
});

describe("isCacheableResponse", () => {
  it.each([404, 500, 302])("never stores status %i", (status) => {
    expect(isCacheableResponse(status, html())).toBe(false);
  });

  it("stores a plain 200", () => {
    expect(isCacheableResponse(200, html())).toBe(true);
  });

  it("never stores Set-Cookie, private or no-store responses", () => {
    expect(isCacheableResponse(200, new Headers({ "set-cookie": "s=1" }))).toBe(false);
    expect(isCacheableResponse(200, new Headers({ "cache-control": "private, max-age=60" }))).toBe(false);
    expect(isCacheableResponse(200, new Headers({ "cache-control": "no-store" }))).toBe(false);
  });
});

describe("isCacheableRequest", () => {
  it("skips POST, /_nuxt/, /admin and /api/admin/x", () => {
    expect(isCacheableRequest("POST", "/work")).toBe(false);
    expect(isCacheableRequest("GET", "/_nuxt/entry.js")).toBe(false);
    expect(isCacheableRequest("GET", "/admin")).toBe(false);
    expect(isCacheableRequest("GET", "/admin/posts?x=1")).toBe(false);
    expect(isCacheableRequest("GET", "/api/admin")).toBe(false);
    expect(isCacheableRequest("GET", "/api/admin/x")).toBe(false);
  });

  it("caches GET pages and the public API", () => {
    expect(isCacheableRequest("GET", "/work")).toBe(true);
    expect(isCacheableRequest("GET", "/api/content/work")).toBe(true);
    // Only the exact segment is excluded.
    expect(isCacheableRequest("GET", "/administrator")).toBe(true);
  });
});

describe("workerCache", () => {
  it("is undefined outside a Worker", () => {
    expect(workerCache()).toBeUndefined();
  });
});
