import { defineEventHandler, getRequestURL, sendWebResponse } from "h3";
import { useRuntimeConfig } from "nitropack/runtime";
import { createEdgeCache, isCacheableRequest, workerCache } from "../utils/edgeCache";

// Serves a cached copy before any page or API handler runs. The edge-cache plugin stores misses.
export default defineEventHandler(async (event) => {
  const cache = workerCache();
  if (!cache || !isCacheableRequest(event.method, event.path, event.headers)) return;
  const edge = createEdgeCache(cache, useRuntimeConfig(event).app.buildId);
  const hit = await edge.match(getRequestURL(event).toString());
  // sendWebResponse marks the event handled, so the plugin's beforeResponse hook does not see a hit.
  if (hit) return sendWebResponse(event, hit);
});
