import { createError, type H3Event } from "h3";

export type AdminEnv = {
  ADMIN_GITHUB_CLIENT_ID?: string;
  ADMIN_GITHUB_CLIENT_SECRET?: string;
  ADMIN_GITHUB_USER_ID?: string;
  ADMIN_GITHUB_MODERATORS?: string;
  ADMIN_SESSION_SECRET?: string;
};

export type AdminConfig = {
  clientId: string;
  clientSecret: string;
  userId: number;
  moderators: string[];
  sessionSecret: string;
};

const MIN_SECRET_LENGTH = 32;

const fail = (problem: string) => ({ ok: false, problem }) as const;

/**
 * Validates the admin Worker secrets. A blank value counts as missing, and an accepted one stays as it is.
 * Problems name the field, never its value.
 */
export function readAdminConfig(
  env: AdminEnv | undefined,
): { ok: true; config: AdminConfig } | { ok: false; problem: string } {
  const clientId = env?.ADMIN_GITHUB_CLIENT_ID;
  const clientSecret = env?.ADMIN_GITHUB_CLIENT_SECRET;
  if (!clientId?.trim() || !clientSecret?.trim()) return fail("GitHub client ID and secret must both be set");

  const rawUserId = env?.ADMIN_GITHUB_USER_ID ?? "";
  const userId = /^\d+$/.test(rawUserId) ? Number(rawUserId) : 0;
  if (!Number.isSafeInteger(userId) || userId < 1) return fail("ADMIN_GITHUB_USER_ID must be a positive integer");

  const moderators = (env?.ADMIN_GITHUB_MODERATORS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (moderators.length === 0) return fail("ADMIN_GITHUB_MODERATORS must list at least one email");

  const sessionSecret = env?.ADMIN_SESSION_SECRET ?? "";
  if (sessionSecret.trim().length < MIN_SECRET_LENGTH) return fail("ADMIN_SESSION_SECRET must be at least 32 characters");

  return { ok: true, config: { clientId, clientSecret, userId, moderators, sessionSecret } };
}

/** The request's admin config. Fails closed: without a valid one, every admin path is a 503. */
export function useAdminConfig(event: H3Event): AdminConfig {
  const result = readAdminConfig(event.context.cloudflare?.env as AdminEnv | undefined);
  if (result.ok) return result.config;
  console.error(`[admin] disabled: ${result.problem}`);
  throw createError({ statusCode: 503, statusMessage: "Service Unavailable" });
}
