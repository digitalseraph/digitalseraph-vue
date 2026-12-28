import { getRequestHeader, type H3Event } from "h3";
import type { AdminSession } from "./adminSession";
import { requestOrigin } from "./requestOrigin";

export const isSafeMethod = (method: string): boolean => method === "GET" || method === "HEAD";

/** Constant-time over equal-length byte arrays; unequal lengths are not equal. */
function sameToken(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const x = encoder.encode(a);
  const y = encoder.encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i]! ^ y[i]!;
  return diff === 0;
}

/** Unsafe methods need a same-origin Origin header and the session's CSRF token. */
export function checkCsrf(event: H3Event, session: AdminSession): boolean {
  if (isSafeMethod(event.method)) return true;
  const origin = getRequestHeader(event, "origin");
  const token = getRequestHeader(event, "x-csrf-token");
  return origin === requestOrigin(event) && token !== undefined && sameToken(token, session.csrf);
}
