import type { D1Database } from "@cloudflare/workers-types";
import { defineEventHandler, getRequestURL, sendWebResponse } from "h3";
import { useRuntimeConfig } from "nitropack/runtime";
import { getContentVersion } from "../utils/contentVersion";
import { createEdgeCache, isCacheableRequest, workerCache, type EdgeCache } from "../utils/edgeCache";

declare module "h3" {
  interface H3EventContext {
    /** Where this request's answer may be stored. Unset when it may not. */
    edgeCache?: EdgeCache;
  }
}

/**
 * Serves a stored copy before any page or API handler runs. The edge-cache plugin stores misses.
 * The version is read before the content, so what a publish overtakes is stored under the old version.
 */
export default defineEventHandler(async (event) => {
  const cache = workerCache();
  if (!cache || !isCacheableRequest(event.method, event.path, event.headers)) return;
  const version = await getContentVersion(event.context.cloudflare?.env?.DB as D1Database | undefined);
  if (!version) return;
  const edge = createEdgeCache(cache, `${useRuntimeConfig(event).app.buildId}.${version}`);
  const hit = await edge.match(getRequestURL(event).toString());
  // sendWebResponse marks the event handled, so the plugin's beforeResponse hook does not see a hit.
  if (hit) return sendWebResponse(event, hit);
  event.context.edgeCache = edge;
});
