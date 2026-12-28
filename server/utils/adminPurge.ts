import type { PublishResponse } from "../../shared/types/admin";
import { purgeSiteCache, type PurgeEnv } from "./purgeSiteCache";

/** Purges the site cache after a write. A failure is logged by the purge and only reported here, never thrown. */
export async function purgeAfterWrite(env: PurgeEnv): Promise<PublishResponse["purge"]> {
  const result = await purgeSiteCache(env);
  if (result.ok) return "ok";
  return result.reason === "not-configured" ? "not-configured" : "failed";
}
