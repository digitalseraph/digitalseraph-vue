// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BROWSER_CACHE_CONTROL,
  EDGE_TTL_SECONDS,
  browserHeaders,
  cacheKey,
  createEdgeCache,
  isCacheableRequest,
  isCacheableResponse,
  serializeBody,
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
const none = () => new Headers();

afterEach(() => vi.restoreAllMocks());
const html = () => new Headers({ "content-type": "text/html;charset=utf-8", "x-frame-options": "DENY" });

describe("createEdgeCache", () => {
  it("a hit from another version is a miss", async () => {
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

  it("a match() that rejects is a miss, so the request renders normally", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = { match: () => Promise.reject(new Error("cache down")) } as unknown as Cache;
    expect(await createEdgeCache(broken, "a").match(url)).toBeUndefined();
    expect(error).toHaveBeenCalledTimes(1);
  });

  it("a put() that rejects does not throw", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = { put: () => Promise.reject(new Error("cache down")) } as unknown as Cache;
    await expect(createEdgeCache(broken, "a").put(url, "x", html())).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledTimes(1);
  });

  // The SSR payload carries route.fullPath, so a page rendered for ?x=... must not become the shared copy.
  it("never stores a page rendered for a query string", async () => {
    const { cache, store } = fakeCache();
    const put = vi.spyOn(cache, "put");
    const edge = createEdgeCache(cache, "a");
    await edge.put(`${url}?x=anything`, "<p>x</p>", html());
    expect(put).not.toHaveBeenCalled();
    expect(store.size).toBe(0);
  });

  it("stores the next page request without a query after a skipped one", async () => {
    const { cache } = fakeCache();
    const put = vi.spyOn(cache, "put");
    const edge = createEdgeCache(cache, "a");
    await edge.put(`${url}?x=anything`, "<p>x</p>", html());
    expect(await edge.match(url)).toBeUndefined();
    await edge.put(url, "<p>clean</p>", html());
    expect(put).toHaveBeenCalledTimes(1);
    expect(await (await edge.match(url))?.text()).toBe("<p>clean</p>");
  });

  it("serves a page request with a query from the clean copy", async () => {
    const { cache } = fakeCache();
    const edge = createEdgeCache(cache, "a");
    await edge.put(url, "<p>clean</p>", html());
    expect(await (await edge.match(`${url}?utm_source=x`))?.text()).toBe("<p>clean</p>");
  });

  it("stores an API response with its query", async () => {
    const { cache } = fakeCache();
    const edge = createEdgeCache(cache, "a");
    const api = "https://digitalseraph.com/api/content/writing?limit=3";
    await edge.put(api, "[]", html());
    expect(await edge.match(api)).toBeDefined();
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
  const key = (u: string) => cacheKey(`https://x.test${u}`, "abc").url;

  it("adds __version to the query", () => {
    expect(key("/api/a?b=1")).toBe("https://x.test/api/a?b=1&__version=abc");
    expect(key("/work")).toBe("https://x.test/work?__version=abc");
  });

  it("keys pages on the pathname only", () => {
    expect(key("/work?utm_source=x")).toBe(key("/work"));
    expect(key("/work?fbclid=1&a=2")).toBe(key("/work"));
  });

  it("keys the API on its sorted query", () => {
    expect(key("/api/content/writing?limit=3&b=1")).toBe(key("/api/content/writing?b=1&limit=3"));
    expect(key("/api/content/writing?limit=3")).not.toBe(key("/api/content/writing?limit=4"));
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
    expect(isCacheableRequest("POST", "/work", none())).toBe(false);
    expect(isCacheableRequest("GET", "/_nuxt/entry.js", none())).toBe(false);
    expect(isCacheableRequest("GET", "/admin", none())).toBe(false);
    expect(isCacheableRequest("GET", "/admin/posts?x=1", none())).toBe(false);
    expect(isCacheableRequest("GET", "/api/admin", none())).toBe(false);
    expect(isCacheableRequest("GET", "/api/admin/x", none())).toBe(false);
  });

  it("caches GET pages and the public API", () => {
    expect(isCacheableRequest("GET", "/work", none())).toBe(true);
    expect(isCacheableRequest("GET", "/api/content/work", none())).toBe(true);
    // Only the exact segment is excluded.
    expect(isCacheableRequest("GET", "/administrator", none())).toBe(true);
  });

  // vue-router matches case-insensitively, so each of these could reach the admin page.
  it.each(["/ADMIN", "/Admin/x", "//admin", "/%61dmin", "/API/ADMIN/x", "/%E0%A4%A", "/_NUXT/x.js"])(
    "never caches %s",
    (path) => {
      expect(isCacheableRequest("GET", path, none())).toBe(false);
    },
  );

  it("never caches a request with a Cookie or Authorization header", () => {
    expect(isCacheableRequest("GET", "/", new Headers({ cookie: "session=1" }))).toBe(false);
    expect(isCacheableRequest("GET", "/", new Headers({ authorization: "Bearer x" }))).toBe(false);
    expect(isCacheableRequest("GET", "/", none())).toBe(true);
  });

  // Cloudflare adds these (bot management, challenges, rate limiting); no app code reads cookies.
  it.each(["__cf_bm=x", "cf_clearance=a; _cfuvid=b", "", " ; ;", "__cf_bm=x;"])(
    "ignores Cloudflare's own cookies and empty pairs: %j is cacheable",
    (cookie) => {
      expect(isCacheableRequest("GET", "/", new Headers({ cookie }))).toBe(true);
    },
  );

  // Any other cookie may be a session, so it fails closed, nameless pairs included.
  it.each(["__cf_bm=x; session=y", "session=y", "x", "=x", "cfx=1"])("bypasses the cache for %j", (cookie) => {
    expect(isCacheableRequest("GET", "/", new Headers({ cookie }))).toBe(false);
  });
});

describe("serializeBody", () => {
  it("keeps a string body and defaults it to text/html", () => {
    const headers = new Headers();
    expect(serializeBody("<p>hi</p>", headers)).toBe("<p>hi</p>");
    expect(headers.get("content-type")).toBe("text/html");
  });

  // Nuxt's renderer hands Nitro the document as bytes.
  it("decodes a rendered page's bytes", () => {
    const headers = new Headers({ "content-type": "text/html;charset=utf-8" });
    expect(serializeBody(new TextEncoder().encode("<p>é</p>"), headers)).toBe("<p>é</p>");
    expect(headers.get("content-type")).toBe("text/html;charset=utf-8");
  });

  it("serializes a JSON body", () => {
    const headers = new Headers();
    expect(serializeBody({ a: 1 }, headers)).toBe('{"a":1}');
    expect(headers.get("content-type")).toBe("application/json");
  });

  it("skips streams and other bodies", () => {
    expect(serializeBody(new ReadableStream(), new Headers())).toBeUndefined();
    expect(serializeBody(undefined, new Headers())).toBeUndefined();
  });
});

describe("workerCache", () => {
  it("is undefined outside a Worker", () => {
    expect(workerCache()).toBeUndefined();
  });
});
