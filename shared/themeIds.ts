// Plain TS, no Vue/Nuxt imports: the shared schemas (and so content.config.ts) import this.
export const THEME_IDS = ["default", "living-type", "departures-board"] as const;

export type ThemeId = (typeof THEME_IDS)[number];

export const THEME_LABELS: Record<ThemeId, string> = {
  default: "Default",
  "living-type": "Living type",
  "departures-board": "Departures board",
};

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === "string" && (THEME_IDS as readonly string[]).includes(value);
}

/** A valid stored visitor choice wins; anything else falls back to the site theme. */
export function resolveActiveTheme(stored: string | null, site: ThemeId): ThemeId {
  return isThemeId(stored) ? stored : site;
}
