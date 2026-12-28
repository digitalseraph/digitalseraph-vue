import { createError, defineEventHandler, sendRedirect, setResponseHeader, setResponseHeaders } from "h3";
import { useAdminConfig } from "../utils/adminConfig";
import { ADMIN_HEADERS, isSignInRequest, normalizePath, requestArea, safeAdminRedirect } from "../utils/adminPaths";
import { readAdminSession } from "../utils/adminSession";
import { checkCsrf } from "../utils/csrf";

// The door to /admin and /api/admin: handlers behind it rely on the session and CSRF checks made here.
export default defineEventHandler(async (event) => {
  const area = requestArea(event);
  if (area === null) return;

  const path = normalizePath(event.path);
  setResponseHeaders(event, ADMIN_HEADERS);
  // The editor frames the preview; the site-wide rule is DENY.
  if (path === "/admin/preview") setResponseHeader(event, "x-frame-options", "SAMEORIGIN");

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
