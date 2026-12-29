const MAX_LENGTH = 80;

/** A title as a part of an address: lowercase ASCII with single hyphens. Empty when no letter or digit is left. */
export const slugify = (title: string): string =>
  title
    // Splits "é" into "e" and its accent, which then goes.
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-/, "")
    .slice(0, MAX_LENGTH)
    .replace(/-$/, "");
