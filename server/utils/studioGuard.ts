// Checks for nuxt-studio's runtime config. nuxt-studio itself fails open: with no
// moderators any GitHub account may sign in, and with no session secret it derives one
// from the OAuth credentials. The studio-guard middleware refuses to serve Studio then.

/** The parts of `runtimeConfig.studio.auth` the guard reads. */
export interface StudioAuth {
  sessionSecret?: string;
  github?: { clientId?: string; clientSecret?: string; moderators?: string };
  gitlab?: { applicationId?: string };
  google?: { clientId?: string };
  sso?: { clientId?: string };
}

// h3 sealed sessions need a password of at least 32 characters.
const MIN_SESSION_SECRET = 32;

/** Returns why Studio must not run with this config, or null when it is safe. Never includes values. */
export function studioConfigProblem(auth: StudioAuth | undefined): string | null {
  const github = auth?.github;
  if (!github?.clientId || !github.clientSecret) return "GitHub client ID and secret must both be set";
  const moderators = (github.moderators ?? "").split(",").map((m) => m.trim()).filter(Boolean);
  if (moderators.length === 0) return "GitHub moderators must list at least one email";
  if ((auth?.sessionSecret ?? "").length < MIN_SESSION_SECRET) {
    return `session secret must be at least ${MIN_SESSION_SECRET} characters`;
  }
  // Only GitHub is configured with a moderator list here; another provider would bypass it.
  if (auth?.gitlab?.applicationId || auth?.google?.clientId || auth?.sso?.clientId) {
    return "only the GitHub provider is allowed";
  }
  return null;
}

// A same-site path of plain URL characters: one leading slash, not followed by another
// slash or a backslash (browsers read "/\" as "//"). No "%": nuxt-studio decodes the stored
// value once more before redirecting, so "%5C" would become "\" there. No query either:
// Studio only ever sends window.location.pathname, and site slugs use [a-z0-9-].
const SAFE_REDIRECT = /^\/(?![/\\])[A-Za-z0-9\-._~/]*$/;

export function isSafeRedirect(path: string): boolean {
  return SAFE_REDIRECT.test(path);
}

/** Studio's editor and server routes (not its static app under /_studio-app). */
export function isStudioPath(path: string): boolean {
  return path === "/_studio" || path.startsWith("/_studio/") || path.startsWith("/__nuxt_studio/");
}
