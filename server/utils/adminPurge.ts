import type { H3Event } from "h3";
import type { PublishResponse } from "../../shared/types/admin";
import { purgeSiteCache, type PurgeEnv } from "./purgeSiteCache";

/**
 * Purges the site cache after a write. The Worker is told to keep the purge alive (closing the tab must not
 * cancel it), and the caller still awaits it to report the result. A failure is logged by the purge and
 * only reported here, never thrown. Unit tests have no execution context, hence the optional call.
 */
export async function purgeAfterWrite(event: H3Event): Promise<PublishResponse["purge"]> {
  const purge = purgeSiteCache((event.context.cloudflare?.env ?? {}) as PurgeEnv);
  event.waitUntil?.(purge);
  const result = await purge;
  if (result.ok) return "ok";
  return result.reason === "not-configured" ? "not-configured" : "failed";
}
