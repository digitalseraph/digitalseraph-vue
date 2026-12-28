import { getRequestURL, getResponseHeaders, getResponseStatus, setResponseHeaders } from "h3";
import { defineNitroPlugin, useRuntimeConfig } from "nitropack/runtime";
import {
  browserHeaders,
  createEdgeCache,
  isCacheableRequest,
  isCacheableResponse,
  serializeBody,
  workerCache,
} from "../utils/edgeCache";

// Stores each cacheable miss after the handler runs; 10.edge-cache middleware serves the hits.
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook("beforeResponse", (event, { body }) => {
    const cache = workerCache();
    if (!cache || !isCacheableRequest(event.method, event.path, event.headers)) return;

    const headers = new Headers();
    for (const [name, value] of Object.entries(getResponseHeaders(event))) {
      if (value === undefined) continue;
      if (Array.isArray(value)) value.forEach((v) => headers.append(name, v));
      else headers.set(name, String(value));
    }
    if (!isCacheableResponse(getResponseStatus(event), headers)) return;

    const text = serializeBody(body, headers);
    if (text === undefined) return;

    setResponseHeaders(event, browserHeaders("MISS"));
    const edge = createEdgeCache(cache, useRuntimeConfig(event).app.buildId);
    // put() logs and swallows its own failures, so a failed store never touches the response.
    event.waitUntil(edge.put(getRequestURL(event).toString(), text, headers));
  });
});
