import { getCookie, sealSession, unsealSession, type H3Event, type SessionConfig } from "h3";

export type SealedCookie = { name: string; maxAge: number };

// __Host- cookies must be Secure, Path=/ and carry no Domain.
export const COOKIE_ATTRIBUTES = { httpOnly: true, secure: true, sameSite: "lax", path: "/" } as const;

// getSession/useSession would also read an x-<name>-session header, so the cookie is sealed and read directly.
const sessionConfig = ({ name, maxAge }: SealedCookie, password: string): SessionConfig => ({
  password,
  name,
  maxAge,
  sessionHeader: false,
});

/** Encrypts and signs the data as a cookie value that expires `maxAge` seconds after `now`. */
export function sealCookieValue(
  cookie: SealedCookie,
  password: string,
  data: Record<string, unknown>,
  now: number = Date.now(),
): Promise<string> {
  // sealSession reads the session from event.context, so a stub event avoids touching any request.
  const stub = { context: { sessions: { [cookie.name]: { id: crypto.randomUUID(), createdAt: now, data } } } };
  return sealSession(stub as unknown as H3Event, sessionConfig(cookie, password));
}

/** The data behind the cookie, or null when absent, tampered or expired. */
export async function readSealedCookie(
  event: H3Event,
  cookie: SealedCookie,
  password: string,
): Promise<{ createdAt: number; data: Record<string, unknown> } | null> {
  const sealed = getCookie(event, cookie.name);
  if (!sealed) return null;
  try {
    const { createdAt, data } = await unsealSession(event, sessionConfig(cookie, password), sealed);
    return typeof createdAt === "number" && data ? { createdAt, data } : null;
  } catch {
    return null;
  }
}
