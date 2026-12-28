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

/**
 * The pathname as the router could see it: decoded, repeated slashes collapsed, lowercased
 * (vue-router matches case-insensitively). Undefined when it does not decode.
 */
function normalizePath(path: string): string | undefined {
  try {
    return decodeURIComponent(path.split("?")[0] ?? "")
      .replace(/\/{2,}/g, "/")
      .toLowerCase();
  } catch {
    return undefined;
  }
}

// Cloudflare's own cookies (__cf_bm, cf_clearance, _cfuvid). No app code reads cookies, so they cannot change a render.
const CLOUDFLARE_COOKIE = /^(__cf|_cf|cf_)/;

/** True when the Cookie header holds any cookie other than Cloudflare's. Empty pairs are skipped; a nameless one counts. */
function hasAppCookie(cookie: string | null): boolean {
  if (!cookie) return false;
  return cookie
    .split(";")
    .map((pair) => pair.trim())
    .filter(Boolean)
    .some((pair) => !CLOUDFLARE_COOKIE.test(pair.split("=")[0]?.trim() ?? ""));
}

/** GETs only, never per-user requests (an app cookie or Authorization) or the never-cached paths. Fails closed. */
export function isCacheableRequest(method: string, path: string, headers: Headers): boolean {
  if (method !== "GET" || headers.has("authorization") || hasAppCookie(headers.get("cookie"))) return false;
  const pathname = normalizePath(path);
  if (pathname === undefined) return false;
  return !NEVER_CACHED.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function isCacheableResponse(status: number, headers: Headers): boolean {
  if (status !== 200 || headers.has("set-cookie")) return false;
  const cacheControl = headers.get("cache-control")?.toLowerCase() ?? "";
  return !cacheControl.includes("private") && !cacheControl.includes("no-store");
}

const isApiPath = (url: URL): boolean => url.pathname.startsWith("/api/");

/**
 * The cache key: a new build id means a new set of keys, so a deploy never serves stale pages.
 * Pages read no query, so they key on the pathname alone (utm_* and fbclid links share a copy);
 * the API keys on its sorted query.
 */
export function cacheKey(url: string, buildId: string): Request {
  const key = new URL(url);
  if (isApiPath(key)) key.searchParams.sort();
  else key.search = "";
  key.searchParams.set("__build", buildId);
  return new Request(key.toString(), { method: "GET" });
}

const isPlainObject = (value: unknown): value is object =>
  Array.isArray(value) || (typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype);

/**
 * The body as h3 will send it, or undefined for bodies the cache skips (streams, errors, Responses).
 * Nuxt's renderer returns a page as UTF-8 bytes, so those are decoded back to its HTML.
 */
export function serializeBody(body: unknown, headers: Headers): string | undefined {
  if (body instanceof Uint8Array) body = new TextDecoder().decode(body);
  if (typeof body === "string") {
    if (!headers.has("content-type")) headers.set("content-type", "text/html");
    return body;
  }
  if (isPlainObject(body)) {
    headers.set("content-type", "application/json");
    return JSON.stringify(body);
  }
  return undefined;
}

/** The headers every cacheable response carries on its way to the browser. */
export function browserHeaders(state: EdgeCacheState): Record<string, string> {
  return { "cache-control": BROWSER_CACHE_CONTROL, "x-edge-cache": state };
}

/** The Worker's default cache; undefined outside a Worker (Node dev, prerender, tests). */
export function workerCache(): Cache | undefined {
  return (globalThis as { caches?: { default?: Cache } }).caches?.default;
}

// Only the message: never the request, its headers or the body.
function logCacheError(op: "match" | "put", error: unknown): void {
  console.error(`[edge-cache] ${op} failed:`, error instanceof Error ? error.message : "unknown error");
}

/** A Cache API wrapper; a no-op when there is no cache (Node dev, prerender, tests). */
export function createEdgeCache(cache: Cache | undefined, buildId: string): EdgeCache {
  if (!cache) {
    return { match: async () => undefined, put: async () => {} };
  }
  return {
    async match(url) {
      // A failing cache is a miss: the request renders as if there were no cache.
      const hit = await cache.match(cacheKey(url, buildId)).catch((error: unknown) => {
        logCacheError("match", error);
        return undefined;
      });
      if (!hit) return undefined;
      const headers = new Headers(hit.headers);
      for (const [name, value] of Object.entries(browserHeaders("HIT"))) headers.set(name, value);
      return new Response(hit.body, { status: hit.status, headers });
    },
    async put(url, body, headers) {
      // A page's SSR output carries its query (route.fullPath in the payload), yet pages are keyed
      // without it: only a render for the bare path may become the shared copy.
      const target = new URL(url);
      if (!isApiPath(target) && target.search) return;
      const stored = new Headers(headers);
      stored.set("cache-control", `public, s-maxage=${EDGE_TTL_SECONDS}`);
      await cache
        .put(cacheKey(url, buildId), new Response(body, { status: 200, headers: stored }))
        .catch((error: unknown) => logCacheError("put", error));
    },
  };
}
