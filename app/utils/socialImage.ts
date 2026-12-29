import { SITE_URL } from "#shared/siteUrl";

const DRAWING = /^(\/og\/[\w-]+)\.svg$/;
// What link previews show. They show no SVG, and hardly any AVIF.
const SHOWN_IN_PREVIEWS = /\.(?:png|jpe?g|webp|gif)$/i;

/** The picture of a shared link: the PNG of a drawing in /og, a photo as it is, or else the site's picture. */
export function socialImage(path?: string | null): string {
  const drawing = path && DRAWING.exec(path)?.[1];
  if (drawing) return `${SITE_URL}${drawing}.png`;
  return `${SITE_URL}${path && SHOWN_IN_PREVIEWS.test(path) ? path : "/og/site.png"}`;
}
