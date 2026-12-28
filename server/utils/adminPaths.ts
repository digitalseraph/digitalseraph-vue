/** Sent on every admin response, errors and redirects included. */
export const ADMIN_HEADERS = { "cache-control": "private, no-store", "x-robots-tag": "noindex, nofollow" } as const;

/**
 * The pathname as the router could see it: decoded, repeated slashes collapsed, lowercased
 * (vue-router matches case-insensitively). Undefined when it does not decode.
 */
export function normalizePath(path: string): string | undefined {
  try {
    return decodeURIComponent(path.split("?")[0] ?? "")
      .replace(/\/{2,}/g, "/")
      .toLowerCase();
  } catch {
    return undefined;
  }
}

export type AdminArea = "auth" | "api" | "page";

const isUnder = (path: string, prefix: string): boolean => path === prefix || path.startsWith(`${prefix}/`);

/** Which guarded area a path is in, or null. An undecodable path still matching a raw prefix stays guarded (fails closed). */
export function adminArea(path: string): AdminArea | null {
  const normalized = normalizePath(path);
  const subject = normalized ?? (path.split("?")[0] ?? "").replace(/\/{2,}/g, "/").toLowerCase();
  if (isUnder(subject, "/api/admin")) return "api";
  if (normalized !== undefined && isUnder(normalized, "/admin/auth")) return "auth";
  return isUnder(subject, "/admin") ? "page" : null;
}

const ADMIN_REDIRECT = /^\/admin(\/[a-z0-9-]+)*$/;

/** A same-site admin path, or "/admin": never an open redirect. */
export function safeAdminRedirect(value: unknown): string {
  return typeof value === "string" && ADMIN_REDIRECT.test(value) ? value : "/admin";
}
