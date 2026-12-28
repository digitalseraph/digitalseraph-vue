import { createError, getQuery } from "h3";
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

  // nuxt-studio stores ?redirect= in a cookie and follows it after sign-in.
  const { redirect } = getQuery(event);
  if (path === "/_studio" && redirect !== undefined && !(typeof redirect === "string" && isSafeRedirect(redirect))) {
    throw createError({ statusCode: 400, statusMessage: "Bad redirect" });
  }
});
