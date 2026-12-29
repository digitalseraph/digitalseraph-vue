import { defineEventHandler, setHeader } from "h3";
import { SITE_URL } from "../../shared/siteUrl";
import { getPublishDates } from "../utils/contentRepo";
import { useDb } from "../utils/db";

interface Entry {
  path: string;
  priority: string;
  changefreq: string;
  /** Left out when nobody knows it: a made-up date teaches search engines to ignore all of them. */
  lastmod?: Date | null;
}

const newest = (dates: (Date | null)[]): Date | null =>
  dates.reduce((latest, date) => (date && (!latest || date > latest) ? date : latest), null);

const toUrl = ({ path, priority, changefreq, lastmod }: Entry): string => `
  <url>
    <loc>${SITE_URL}${path}</loc>${lastmod ? `\n    <lastmod>${lastmod.toISOString().slice(0, 10)}</lastmod>` : ""}
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;

export default defineEventHandler(async (event) => {
  setHeader(event, "Content-Type", "application/xml; charset=utf-8");

  const { about, resume, work, posts } = await getPublishDates(useDb(event));
  const newestWork = newest(work.map(({ publishedAt }) => publishedAt));
  const newestPost = newest(posts.map(({ publishedAt }) => publishedAt));

  const entries: Entry[] = [
    { path: "/", priority: "1.0", changefreq: "monthly", lastmod: newest([about, resume, newestWork, newestPost]) },
    // It shows the title and employer of the resume.
    { path: "/about", priority: "0.8", changefreq: "monthly", lastmod: newest([about, resume]) },
    { path: "/resume", priority: "0.9", changefreq: "monthly", lastmod: resume },
    { path: "/work", priority: "0.8", changefreq: "monthly", lastmod: newestWork },
    { path: "/writing", priority: "0.7", changefreq: "weekly", lastmod: newestPost },
    { path: "/contact", priority: "0.5", changefreq: "yearly" },
    ...work.map(({ slug, publishedAt }) => ({ path: `/work/${slug}`, priority: "0.7", changefreq: "yearly", lastmod: publishedAt })),
    ...posts.map(({ slug, publishedAt }) => ({ path: `/writing/${slug}`, priority: "0.6", changefreq: "yearly", lastmod: publishedAt })),
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.map(toUrl).join("")}
</urlset>`;
});
