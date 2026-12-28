import { getRequestURL, getResponseHeaders, getResponseStatus, setResponseHeaders } from "h3";
import { defineNitroPlugin, useRuntimeConfig } from "nitropack/runtime";
import { browserHeaders, createEdgeCache, isCacheableRequest, isCacheableResponse, workerCache } from "../utils/edgeCache";

const isPlainObject = (value: unknown): value is object =>
  Array.isArray(value) || (typeof value === "object" && value !== null && Object.getPrototypeOf(value) === Object.prototype);

/** The body as h3 will send it, or undefined for bodies the cache skips (streams, buffers, errors, Responses). */
function serialize(body: unknown, headers: Headers): string | undefined {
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

// Stores each cacheable miss after the handler runs; 10.edge-cache middleware serves the hits.
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook("beforeResponse", (event, { body }) => {
    const cache = workerCache();
    if (!cache || !isCacheableRequest(event.method, event.path)) return;

    const headers = new Headers();
    for (const [name, value] of Object.entries(getResponseHeaders(event))) {
      if (value === undefined) continue;
      if (Array.isArray(value)) value.forEach((v) => headers.append(name, v));
      else headers.set(name, String(value));
    }
    if (!isCacheableResponse(getResponseStatus(event), headers)) return;

    const text = serialize(body, headers);
    if (text === undefined) return;

    setResponseHeaders(event, browserHeaders("MISS"));
    const edge = createEdgeCache(cache, useRuntimeConfig(event).app.buildId);
    event.waitUntil(
      edge.put(getRequestURL(event).toString(), text, headers).catch((error: unknown) => {
        console.error("[edge-cache] put failed:", error instanceof Error ? error.message : error);
      }),
    );
  });
});
