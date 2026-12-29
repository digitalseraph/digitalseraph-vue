import { SITE_URL } from "#shared/siteUrl";
import { socialImage } from "./socialImage";

/** Absolute URL of the About portrait for structured data; the site image when no portrait is set. */
export function portraitUrl(portrait?: { src: string } | null): string {
  return portrait?.src ? `${SITE_URL}${portrait.src}` : socialImage();
}
