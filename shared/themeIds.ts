// Plain TS, no Vue/Nuxt imports: the shared schemas import this.
export const THEME_IDS = [
  "default", "living-type", "departures-board", "live-system", "x-ray", "bug-hunt", "query",
  "portrait", "profile", "one-screen", "reading",
] as const;

export type ThemeId = (typeof THEME_IDS)[number];

export const THEME_LABELS: Record<ThemeId, string> = {
  default: "Default",
  "living-type": "Living type",
  "departures-board": "Departures board",
  "live-system": "Live system",
  "x-ray": "X-ray",
  "bug-hunt": "Bug hunt",
  query: "Query",
  portrait: "Portrait",
  profile: "Profile",
  "one-screen": "One screen",
  reading: "Reading",
};

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && (THEME_IDS as readonly string[]).includes(value);
}

/** A valid stored visitor choice wins; anything else falls back to the site theme. */
export function resolveActiveTheme(stored: string | null, site: ThemeId): ThemeId {
  return isThemeId(stored) ? stored : site;
}

/** What visitors can choose from: the themes that the site offers and always its own. No list means all of them. */
export function offeredThemes(themes: readonly ThemeId[] | undefined, site: ThemeId): ThemeId[] {
  return THEME_IDS.filter((id) => id === site || !themes || themes.includes(id));
}
