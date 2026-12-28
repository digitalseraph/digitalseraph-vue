export interface PurgeEnv {
  CLOUDFLARE_ZONE_ID?: string;
  CLOUDFLARE_PURGE_TOKEN?: string;
}

/** Longer than any purge takes; a hung request ends as a failure the author can retry. */
export const PURGE_TIMEOUT_MS = 10_000;

export type PurgeResult =
  | { ok: true }
  | { ok: false; reason: "not-configured" | "api-error"; status?: number };

/**
 * Purges the whole zone's cache. Every failure is logged, never with the token.
 * Callers decide what a failure means (a publish still succeeds; pages update when the cache is next purged).
 */
export async function purgeSiteCache(
  env: PurgeEnv,
  fetcher: typeof fetch = fetch,
  signal: AbortSignal = AbortSignal.timeout(PURGE_TIMEOUT_MS),
): Promise<PurgeResult> {
  const zoneId = env.CLOUDFLARE_ZONE_ID;
  const token = env.CLOUDFLARE_PURGE_TOKEN;
  if (!zoneId || !token) {
    console.error("[purgeSiteCache] CLOUDFLARE_ZONE_ID or CLOUDFLARE_PURGE_TOKEN is not set");
    return { ok: false, reason: "not-configured" };
  }

  let res: Response;
  try {
    res = await fetcher(`https://api.cloudflare.com/client/v4/zones/${zoneId}/purge_cache`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ purge_everything: true }),
      signal,
    });
  } catch (error) {
    // Only the message: an error object could carry the request, and with it the token.
    console.error("[purgeSiteCache] request failed:", error instanceof Error ? error.message : "unknown error");
    return { ok: false, reason: "api-error" };
  }

  const json = (await res.json().catch(() => null)) as { success?: boolean; errors?: unknown } | null;
  if (res.ok && json?.success === true) return { ok: true };

  console.error(`[purgeSiteCache] Cloudflare API returned ${res.status}:`, JSON.stringify(json?.errors ?? null));
  return { ok: false, reason: "api-error", status: res.status };
}
