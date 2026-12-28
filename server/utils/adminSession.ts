import { deleteCookie, getCookie, sealSession, setCookie, unsealSession, type H3Event, type SessionConfig } from "h3";
import type { AdminConfig } from "./adminConfig";

export const SESSION_COOKIE = "__Host-ds_admin";
export const SESSION_MAX_AGE_S = 604_800;

export type AdminSessionData = { userId: number; login: string; csrf: string };
export type AdminSession = AdminSessionData & { createdAt: number };

const CSRF_BYTES = 32;

// getSession/useSession would also read an x-<name>-session header, so the cookie is sealed and read directly.
const sessionConfig = (password: string): SessionConfig => ({
  password,
  name: SESSION_COOKIE,
  maxAge: SESSION_MAX_AGE_S,
  sessionHeader: false,
});

// __Host- cookies must be Secure, Path=/ and carry no Domain.
const COOKIE_ATTRIBUTES = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;

/** Seals a session as the cookie value. Also used by the e2e helper. */
export function sealAdminSession(password: string, data: AdminSessionData, now: number = Date.now()): Promise<string> {
  // sealSession reads the session from event.context, so a stub event avoids touching any request.
  const stub = { context: { sessions: { [SESSION_COOKIE]: { id: crypto.randomUUID(), createdAt: now, data } } } };
  return sealSession(stub as unknown as H3Event, sessionConfig(password));
}

/** The session behind the cookie, or null when absent, tampered, expired or for another user. */
export async function readAdminSession(event: H3Event, config: AdminConfig): Promise<AdminSession | null> {
  const sealed = getCookie(event, SESSION_COOKIE);
  if (!sealed) return null;
  try {
    const { createdAt, data } = await unsealSession(event, sessionConfig(config.sessionSecret), sealed);
    if (typeof createdAt !== "number" || !data) return null;
    const { userId, login, csrf } = data as Partial<AdminSessionData>;
    if (userId !== config.userId || typeof login !== "string" || typeof csrf !== "string") return null;
    return { userId, login, csrf, createdAt };
  } catch {
    return null;
  }
}

export async function startAdminSession(
  event: H3Event,
  config: AdminConfig,
  user: { id: number; login: string },
): Promise<AdminSession> {
  // Web APIs only (no Buffer): base64url of 32 random bytes.
  const bytes = crypto.getRandomValues(new Uint8Array(CSRF_BYTES));
  const csrf = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const data: AdminSessionData = { userId: user.id, login: user.login, csrf };
  const createdAt = Date.now();
  const sealed = await sealAdminSession(config.sessionSecret, data, createdAt);
  setCookie(event, SESSION_COOKIE, sealed, { ...COOKIE_ATTRIBUTES, maxAge: SESSION_MAX_AGE_S });
  return { ...data, createdAt };
}

export function endAdminSession(event: H3Event): void {
  deleteCookie(event, SESSION_COOKIE, COOKIE_ATTRIBUTES);
}
