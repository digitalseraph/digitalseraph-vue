import { parse } from "yaml";
import { THEME_IDS, isThemeId, type ThemeId } from "./ids";

/** Reads the build-time default theme from the text of content/site.yml. */
export function readSiteTheme(yamlText: string): ThemeId {
  const theme = (parse(yamlText) as { theme?: unknown } | null)?.theme;
  if (theme === undefined) return "default";
  if (!isThemeId(theme)) {
    throw new Error(`content/site.yml: theme "${String(theme)}" is not one of ${THEME_IDS.join(", ")}`);
  }
  return theme;
}
