import { deleteCookie, setCookie, type H3Event } from "h3";
import type { AdminConfig } from "./adminConfig";
import { randomToken } from "./base64url";
import { COOKIE_ATTRIBUTES, readSealedCookie, sealCookieValue } from "./sealedCookie";

export const SESSION_COOKIE = "__Host-ds_admin";
export const SESSION_MAX_AGE_S = 604_800;

export type AdminSessionData = { userId: number; login: string; csrf: string };
export type AdminSession = AdminSessionData & { createdAt: number };

declare module "h3" {
  interface H3EventContext {
    /** Set by the admin guard once the session is verified. */
    adminSession?: AdminSession;
  }
}

const COOKIE = { name: SESSION_COOKIE, maxAge: SESSION_MAX_AGE_S };

/** Seals a session as the cookie value. Also used by the e2e helper. */
export function sealAdminSession(password: string, data: AdminSessionData, now: number = Date.now()): Promise<string> {
  return sealCookieValue(COOKIE, password, data, now);
}

/** The session behind the cookie, or null when absent, tampered, expired or for another user. */
export async function readAdminSession(event: H3Event, config: AdminConfig): Promise<AdminSession | null> {
  const sealed = await readSealedCookie(event, COOKIE, config.sessionSecret);
  if (!sealed) return null;
  const { userId, login, csrf } = sealed.data as Partial<AdminSessionData>;
  if (userId !== config.userId || typeof login !== "string" || typeof csrf !== "string") return null;
  return { userId, login, csrf, createdAt: sealed.createdAt };
}

export async function startAdminSession(
  event: H3Event,
  config: AdminConfig,
  user: { id: number; login: string },
): Promise<AdminSession> {
  const data: AdminSessionData = { userId: user.id, login: user.login, csrf: randomToken() };
  const createdAt = Date.now();
  const sealed = await sealAdminSession(config.sessionSecret, data, createdAt);
  setCookie(event, SESSION_COOKIE, sealed, { ...COOKIE_ATTRIBUTES, maxAge: SESSION_MAX_AGE_S });
  return { ...data, createdAt };
}

export function endAdminSession(event: H3Event): void {
  deleteCookie(event, SESSION_COOKIE, COOKIE_ATTRIBUTES);
}
