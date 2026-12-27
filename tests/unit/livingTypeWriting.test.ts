// @vitest-environment nuxt
import { describe, it, expect, vi } from "vitest";
import { ref } from "vue";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import WritingIndexView from "~/themes/living-type/views/WritingIndexView.vue";
import PostView from "~/themes/living-type/views/PostView.vue";
import { THEME_VIEWS } from "~/themes/registry";
import type { WritingCollectionItem } from "@nuxt/content";

const siblings = ref<Record<string, unknown>>({ prev: null, next: null });
vi.mock("~/composables/useSiblings", () => ({ usePostSiblings: () => siblings }));

const post = (stem: string, title: string, date: string, extra: Record<string, unknown> = {}) =>
  ({ id: stem, stem, title, date, excerpt: "e", tags: ["vue", "nuxt"], body: { value: ["one two three"] }, ...extra }) as unknown as WritingCollectionItem;

const stubs = { ContentRenderer: { template: "<p class='body'>Body</p>" } };

describe("living type writing index", () => {
  const posts = [post("writing/c", "Gamma", "2026-03-12"), post("writing/b", "Beta", "2026-01-02"), post("writing/a", "Alpha", "2025-07-04")];

  it("groups posts under year h2s, with dated h3 rows", async () => {
    const wrapper = await mountSuspended(WritingIndexView, { props: { posts } });
    expect(wrapper.get("h1").text()).toBe("Writing");
    expect(wrapper.findAll("h2").map((h) => h.text())).toEqual(["2026", "2025"]);
    const rows = wrapper.findAll("a.lt-row");
    expect(rows.map((r) => r.get("h3").text())).toEqual(["Gamma", "Beta", "Alpha"]);
    expect(rows[0]!.attributes("href")).toBe("/writing/c");
    expect(rows[0]!.get(".lt-row__cell").text()).toBe("Mar 12, 2026");
  });

  it("shows 'No posts yet.' and no year headings when empty", async () => {
    const wrapper = await mountSuspended(WritingIndexView, { props: { posts: [] } });
    expect(wrapper.text()).toContain("No posts yet.");
    expect(wrapper.find("h2").exists()).toBe(false);
    expect(wrapper.find("a.lt-row").exists()).toBe(false);
  });
});

describe("living type post", () => {
  const p = post("writing/c", "Gamma", "2026-03-12");

  it("shows Published, Reading time and Tags facts", async () => {
    siblings.value = { prev: null, next: null };
    const wrapper = await mountSuspended(PostView, { props: { post: p }, global: { stubs } });
    expect(wrapper.get("h1").text()).toBe("Gamma");
    expect(wrapper.findAll("dt").map((d) => d.text())).toEqual(["Published", "Reading time", "Tags"]);
    const dd = wrapper.findAll("dd").map((d) => d.text());
    expect(dd[0]).toBe("Mar 12, 2026");
    expect(dd[1]).toMatch(/^\d+ min$/);
    expect(dd[2]).toBe("vue, nuxt");
  });

  it("omits the Tags fact when there are no tags", async () => {
    const wrapper = await mountSuspended(PostView, { props: { post: post("writing/c", "Gamma", "2026-03-12", { tags: [] }) }, global: { stubs } });
    expect(wrapper.findAll("dt").map((d) => d.text())).toEqual(["Published", "Reading time"]);
  });

  it("renders prev/next rows, omitting a null side", async () => {
    siblings.value = { prev: { slug: "old", title: "Old one" }, next: null };
    const wrapper = await mountSuspended(PostView, { props: { post: p }, global: { stubs } });
    const rows = wrapper.findAll("a.lt-row");
    expect(rows).toHaveLength(1);
    expect(rows[0]!.attributes("href")).toBe("/writing/old");
    expect(rows[0]!.text()).toContain("Previous post");
  });
});

describe("living type registry (writing)", () => {
  it("registers the writing views", () => {
    expect(THEME_VIEWS["living-type"].writingIndex).toBeTypeOf("function");
    expect(THEME_VIEWS["living-type"].post).toBeTypeOf("function");
  });
});
