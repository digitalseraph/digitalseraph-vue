// @vitest-environment nuxt
import { beforeEach, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { usePageSeo } from "~/composables/usePageSeo";

const { seo, head } = vi.hoisted(() => ({ seo: vi.fn(), head: vi.fn() }));
mockNuxtImport("useSeoMeta", () => seo);
mockNuxtImport("useHead", () => head);
beforeEach(() => { seo.mockClear(); head.mockClear(); });

/** The tags a page sets, with getters answered. */
async function tags(route: string, options: Parameters<typeof usePageSeo>[0]) {
  await mountSuspended(defineComponent({ setup: () => { usePageSeo(options); return () => h("p"); } }), { route });
  const given = seo.mock.lastCall![0] as Record<string, unknown>;
  return Object.fromEntries(Object.entries(given).map(([key, value]) => [key, typeof value === "function" ? value() : value]));
}

it("gives a page its title, description, address and picture", async () => {
  expect(await tags("/about", { title: "About", description: "Who I am." })).toEqual({
    title: "About — digitalseraph", ogTitle: "About — digitalseraph",
    description: "Who I am.", ogDescription: "Who I am.",
    ogUrl: "https://digitalseraph.com/about", ogType: "website", ogSiteName: "digitalseraph",
    ogImage: "https://digitalseraph.com/og/site.png", twitterCard: "summary_large_image",
  });
  expect(head).toHaveBeenLastCalledWith({ link: [{ rel: "canonical", href: "https://digitalseraph.com/about" }] });
});

it("leaves the query and the hash out of the address", async () => {
  expect(await tags("/work?utm_source=x#top", { title: "Work", description: "d" })).toMatchObject({ ogUrl: "https://digitalseraph.com/work" });
});

// The router takes /ABOUT for /about, and one page must not have two addresses.
it("gives the same address however the path is typed", async () => {
  expect(await tags("/ABOUT", { title: "About", description: "d" })).toMatchObject({ ogUrl: "https://digitalseraph.com/about" });
});

it("keeps the home page's own title and address", async () => {
  expect(await tags("/", { title: "David Miller — digitalseraph.com", description: "d", isFullTitle: true })).toMatchObject({
    title: "David Miller — digitalseraph.com", ogUrl: "https://digitalseraph.com/",
  });
});

it("follows values that change, and takes another text for sharing", async () => {
  expect(await tags("/work/x", { title: () => "Jump", description: () => "Long.", social: "Short.", image: () => "/og/jump.svg", type: "article" }))
    .toMatchObject({ title: "Jump — digitalseraph", description: "Long.", ogDescription: "Short.", ogImage: "https://digitalseraph.com/og/jump.png", ogType: "article" });
});
