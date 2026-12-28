/** How long the edge keeps a copy: a year, since a publish purges the whole cache. */
export const EDGE_TTL_SECONDS = 31_536_000;
/** Browsers always revalidate, so a purge reaches them on the next request. */
export const BROWSER_CACHE_CONTROL = "public, max-age=0, must-revalidate";

export type EdgeCacheState = "HIT" | "MISS";

export interface EdgeCache {
  match(url: string): Promise<Response | undefined>;
  put(url: string, body: string, headers: Headers): Promise<void>;
}

// Hashed build assets are served by the assets layer; admin pages and API are per user.
const NEVER_CACHED = ["/_nuxt", "/api/admin", "/admin"];

export function isCacheableRequest(method: string, path: string): boolean {
  if (method !== "GET") return false;
  const pathname = path.split("?")[0] ?? "";
  return !NEVER_CACHED.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function isCacheableResponse(status: number, headers: Headers): boolean {
  if (status !== 200 || headers.has("set-cookie")) return false;
  const cacheControl = headers.get("cache-control")?.toLowerCase() ?? "";
  return !cacheControl.includes("private") && !cacheControl.includes("no-store");
}

/** The cache key: a new build id means a new set of keys, so a deploy never serves stale pages. */
export function cacheKey(url: string, buildId: string): Request {
  const key = new URL(url);
  key.searchParams.set("__build", buildId);
  return new Request(key.toString(), { method: "GET" });
}

/** The headers every cacheable response carries on its way to the browser. */
export function browserHeaders(state: EdgeCacheState): Record<string, string> {
  return { "cache-control": BROWSER_CACHE_CONTROL, "x-edge-cache": state };
}

/** The Worker's default cache; undefined outside a Worker (Node dev, prerender, tests). */
export function workerCache(): Cache | undefined {
  return (globalThis as { caches?: { default?: Cache } }).caches?.default;
}

/** A Cache API wrapper; a no-op when there is no cache (Node dev, prerender, tests). */
export function createEdgeCache(cache: Cache | undefined, buildId: string): EdgeCache {
  if (!cache) {
    return { match: async () => undefined, put: async () => {} };
  }
  return {
    async match(url) {
      const hit = await cache.match(cacheKey(url, buildId));
      if (!hit) return undefined;
      const headers = new Headers(hit.headers);
      for (const [name, value] of Object.entries(browserHeaders("HIT"))) headers.set(name, value);
      return new Response(hit.body, { status: hit.status, headers });
    },
    async put(url, body, headers) {
      const stored = new Headers(headers);
      stored.set("cache-control", `public, s-maxage=${EDGE_TTL_SECONDS}`);
      await cache.put(cacheKey(url, buildId), new Response(body, { status: 200, headers: stored }));
    },
  };
}
