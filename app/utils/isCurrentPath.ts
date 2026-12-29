/** A nav link is current on its own page and on pages beneath it (/work/01-jump marks Work). */
export function isCurrentPath(path: string, to: string): boolean {
  return path === to || path.startsWith(`${to}/`);
}
