import { getRequestHeader, send, setResponseHeaders, setResponseStatus } from "h3";
import type { NitroErrorHandler } from "nitropack/types";
import { ADMIN_HEADERS, adminArea } from "../utils/adminPaths";

/**
 * Keeps the admin headers on JSON errors: Nitro's own handler answers every 404 with `cache-control: no-cache`.
 * Registered before Nuxt's handler (nuxt.config.ts), which still renders the error page for a page load.
 */
const adminError: NitroErrorHandler = async (error, event, { defaultHandler }) => {
  const area = adminArea(event.path);
  const isPageLoad = area !== "api" && getRequestHeader(event, "accept")?.includes("text/html");
  if (area === null || isPageLoad) return;

  const { status, statusText, headers, body } = await defaultHandler(error, event, { json: true });
  setResponseHeaders(event, { ...headers, ...ADMIN_HEADERS });
  setResponseStatus(event, status, statusText);
  return send(event, typeof body === "string" ? body : JSON.stringify(body));
};

export default adminError;
