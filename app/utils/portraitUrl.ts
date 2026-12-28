const SITE = "https://digitalseraph.com";

/** Absolute URL of the About portrait for structured data; the site image when no portrait is set. */
export function portraitUrl(portrait?: { src: string } | null): string {
  return portrait?.src ? `${SITE}${portrait.src}` : `${SITE}/og/site.svg`;
}
