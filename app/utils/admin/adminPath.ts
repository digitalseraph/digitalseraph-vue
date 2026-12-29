// Mirrors normalizePath in server/utils/adminPaths.ts; tests/unit/adminPath.test.ts checks that both agree.
function normalize(path: string): string {
  const pathname = path.split("?")[0] ?? "";
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    // Kept as it is: an admin path that does not decode is still an admin path.
  }
  return decoded.replace(/\/{2,}/g, "/").toLowerCase();
}

/** True for /admin and everything below it, however it is spelled. */
export function isAdminPath(path: string): boolean {
  const normalized = normalize(path);
  return normalized === "/admin" || normalized.startsWith("/admin/");
}

/** True for the page the editor frames, the one admin page that renders a theme. */
export function isPreviewPath(path: string): boolean {
  return normalize(path).replace(/\/$/, "") === "/admin/preview";
}
