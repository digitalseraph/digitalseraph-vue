import { createError, deleteCookie, getCookie, getQuery, type H3Event } from "h3";
import { isSafeRedirect, isStudioPath, studioConfigProblem, type StudioAuth } from "../utils/studioGuard";

// Runs before nuxt-studio's own middleware and routes (scanned server/middleware comes
// first), so it sees the runtime config before studio-env fills fallbacks or derives a
// session secret. Errors here are answered by the studio-error-scrub plugin.
export default defineEventHandler((event) => {
  if (import.meta.dev) return; // Studio dev mode has no sign-in.
  const path = event.path.split("?")[0] ?? "";
  if (!isStudioPath(path)) return;

  const auth = (useRuntimeConfig(event).studio as { auth?: StudioAuth } | undefined)?.auth;
  const problem = studioConfigProblem(auth);
  if (problem) {
    // The reason goes to the Worker log only; it never names a value.
    console.error(`[studio-guard] Studio disabled: ${problem}`);
    throw createError({ statusCode: 503, statusMessage: "Studio unavailable" });
  }

  // nuxt-studio stores ?redirect= in a cookie (on /_studio, and /_studio/ which routes
  // there too) and follows it after sign-in. No other Studio route reads `redirect`.
  const { redirect, code } = getQuery(event);
  if (redirect !== undefined && !(typeof redirect === "string" && isSafeRedirect(redirect))) {
    throw createError({ statusCode: 400, statusMessage: "Bad redirect" });
  }

  // Defense in depth: a cookie set some other way must not steer the callback either.
  // The router also matches a trailing slash.
  const isCallback = path.replace(/\/+$/, "") === "/__nuxt_studio/auth/github" && code !== undefined;
  if (isCallback) dropUnsafeStoredRedirect(event);
});

const REDIRECT_COOKIE = "studio-redirect";

/** Reads the cookie the way the callback will (getCookie, then decodeURIComponent once more). */
function dropUnsafeStoredRedirect(event: H3Event) {
  const stored = getCookie(event, REDIRECT_COOKIE);
  if (stored === undefined) return;
  let value: string | undefined;
  try {
    value = decodeURIComponent(stored);
  } catch {
    value = undefined;
  }
  if (value !== undefined && isSafeRedirect(value)) return;
  // Clear it in the browser (same path nuxt-studio sets it with) and hide it from the
  // callback handler, which reads this request's cookie header; it then falls back to "/".
  deleteCookie(event, REDIRECT_COOKIE, { path: "/" });
  const header = event.node.req.headers.cookie ?? "";
  event.node.req.headers.cookie = header
    .split(";")
    .filter((pair) => pair.split("=")[0]?.trim() !== REDIRECT_COOKIE)
    .join(";");
}
