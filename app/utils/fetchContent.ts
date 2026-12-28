import type { Ref } from "vue";

/**
 * GET a content API URL. On the server the call runs in-process, and a bare `$fetch` would drop
 * the page request's context, Cloudflare bindings (D1) included; `useRequestFetch` forwards it.
 * Call it inside setup or a `useAsyncData` handler, where the Nuxt app is available.
 */
export function fetchContent<T>(url: string, query?: Record<string, string | number>): Promise<T> {
  // Typed API routes would infer the JSON-serialized handler type; callers name the item type instead.
  return useRequestFetch()(url, { query }) as Promise<T>;
}

/** Like `fetchContent`, but `null` when it is a 404 (a missing or unpublished item); any other error is rethrown. */
export async function fetchOrNull<T>(url: string): Promise<T | null> {
  try {
    return await fetchContent<T>(url);
  } catch (error: unknown) {
    if ((error as { statusCode?: number })?.statusCode === 404) return null;
    throw error;
  }
}

/**
 * Turns a failed content read into a fatal error page with its status (500 for a D1 failure),
 * so a page never answers 200 with missing content or a 404 for an item that may exist.
 */
export function throwIfLoadFailed(error: Ref<unknown>): void {
  if (!error.value) return;
  const statusCode = (error.value as { statusCode?: number }).statusCode ?? 500;
  throw createError({ statusCode, statusMessage: "Content failed to load", fatal: true });
}
