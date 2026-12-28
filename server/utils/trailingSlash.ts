/**
 * Where a trailing-slash path should 301 to (the bare path, query kept), or null when it should not
 * redirect: `/` itself, unsafe methods (a 301 turns a POST into a GET), paths whose bare form would
 * start with `//` or `/\`, which a browser reads as another host, and paths with a control character:
 * browsers strip tabs and newlines, so `/<tab>/host` is `//host` too, and a newline is not a valid header.
 */
export function trailingSlashRedirect(method: string, path: string): string | null {
  if (method !== "GET" && method !== "HEAD") return null;
  const queryAt = path.indexOf("?");
  const pathname = queryAt === -1 ? path : path.slice(0, queryAt);
  const query = queryAt === -1 ? "" : path.slice(queryAt);
  if (/\p{Cc}/u.test(pathname)) return null;
  if (!/^\/[^/\\].*\/$/.test(pathname)) return null;
  return pathname.replace(/\/+$/, "") + query;
}
