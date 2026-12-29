import {
  createError,
  defineEventHandler,
  getResponseHeader,
  sendRedirect,
  setResponseHeader,
  setResponseHeaders,
  type H3Event,
} from "h3";
import { useAdminConfig } from "../utils/adminConfig";
import { ADMIN_HEADERS, isSignInRequest, normalizePath, requestArea, safeAdminRedirect } from "../utils/adminPaths";
import { readAdminSession } from "../utils/adminSession";
import { checkCsrf } from "../utils/csrf";

const CSP = "content-security-policy-report-only";

/** The editor frames the preview; the site-wide headers, which the route rules have set by now, allow no frame. */
function allowEditorToFrame(event: H3Event): void {
  setResponseHeader(event, "x-frame-options", "SAMEORIGIN");
  const policy = getResponseHeader(event, CSP);
  if (typeof policy !== "string") return;
  setResponseHeader(event, CSP, policy.replace("frame-ancestors 'none'", "frame-ancestors 'self'"));
}

// The door to /admin and /api/admin: handlers behind it rely on the session and CSRF checks made here.
export default defineEventHandler(async (event) => {
  const area = requestArea(event);
  if (area === null) return;

  const path = normalizePath(event.path);
  setResponseHeaders(event, ADMIN_HEADERS);
  if (path === "/admin/preview") allowEditorToFrame(event);

  const config = useAdminConfig(event);
  if (area === "auth") {
    // Anything else here would reach the page renderer without a session.
    if (!isSignInRequest(event)) throw createError({ statusCode: 404, statusMessage: "Not Found" });
    return;
  }

  const session = await readAdminSession(event, config);
  if (!session) {
    if (area === "api") throw createError({ statusCode: 401, statusMessage: "Unauthorized" });
    return sendRedirect(event, `/admin/auth/login?redirect=${encodeURIComponent(safeAdminRedirect(path))}`, 302);
  }
  if (area === "api" && !checkCsrf(event, session)) {
    throw createError({ statusCode: 403, statusMessage: "Forbidden" });
  }
  event.context.adminSession = session;
});
