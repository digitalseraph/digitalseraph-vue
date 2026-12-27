// Primary navigation, shared by the header and the menu.
export const DB_NAV = [
  { label: "Work", to: "/work" },
  { label: "Writing", to: "/writing" },
  { label: "Résumé", to: "/resume" },
  { label: "About", to: "/about" },
  { label: "Contact", to: "/contact" },
] as const;

/** A nav link is current on its own page and on pages beneath it (/work/01-jump marks Work). */
export function isCurrent(path: string, to: string): boolean {
  return path === to || path.startsWith(`${to}/`);
}
