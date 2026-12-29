import { toValue, type MaybeRefOrGetter } from "vue";
import { SITE_URL } from "#shared/siteUrl";
import { socialImage } from "~/utils/socialImage";

interface PageSeo {
  title: MaybeRefOrGetter<string>;
  /** The title as it is, without the site's name after it. */
  isFullTitle?: boolean;
  /** For search results. */
  description: MaybeRefOrGetter<string>;
  /** For shared links, when it says something else. */
  social?: MaybeRefOrGetter<string>;
  /** A path on this site, such as a project's cover. */
  image?: MaybeRefOrGetter<string | null | undefined>;
  type?: "website" | "article";
}

/** The tags that search engines and link previews read. Every page calls it once. */
export function usePageSeo({ title, isFullTitle, description, social, image, type = "website" }: PageSeo): void {
  // The router takes /ABOUT for /about; every path of the site is lower case.
  const url = `${SITE_URL}${useRoute().path.toLowerCase()}`;
  const fullTitle = () => (isFullTitle ? toValue(title) : `${toValue(title)} — digitalseraph`);
  useSeoMeta({
    title: fullTitle,
    ogTitle: fullTitle,
    description: () => toValue(description),
    ogDescription: () => toValue(social ?? description),
    ogUrl: url,
    ogType: type,
    ogSiteName: "digitalseraph",
    ogImage: () => socialImage(toValue(image)),
    twitterCard: "summary_large_image",
  });
  useHead({ link: [{ rel: "canonical", href: url }] });
}
