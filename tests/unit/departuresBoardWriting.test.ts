// @vitest-environment nuxt
import { describe, it, expect, vi } from "vitest";
import { ref } from "vue";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import WritingIndexView from "~/themes/departures-board/views/WritingIndexView.vue";
import PostView from "~/themes/departures-board/views/PostView.vue";
import { THEME_VIEWS } from "~/themes/registry";
import type { WritingCollectionItem } from "@nuxt/content";

const siblings = ref<Record<string, unknown>>({ prev: null, next: null });
vi.mock("~/composables/useSiblings", () => ({ usePostSiblings: () => siblings }));

const post = (stem: string, title: string, date: string, extra: Record<string, unknown> = {}) =>
  ({ id: stem, stem, title, date, excerpt: "e", tags: ["vue", "nuxt"], body: { value: ["one two three"] }, ...extra }) as unknown as WritingCollectionItem;

const stubs = { ContentRenderer: { template: "<h2 id='sec'><a href='#sec'>Sec</a></h2><p class='body'>Body</p>" } };

describe("departures board writing index", () => {
  const posts = [post("writing/c", "Gamma", "2026-03-12"), post("writing/b", "Beta", "2026-01-02"), post("writing/a", "Alpha", "2025-07-04")];

  it("renders a static board h1 'Writing' and the Date and Post column labels", async () => {
    const wrapper = await mountSuspended(WritingIndexView, { props: { posts } });
    expect(wrapper.get("h1 .sr-only").text()).toBe("Writing");
    expect(wrapper.get(".db-board").attributes("data-enter")).toBeUndefined();
    const cols = wrapper.get(".db-cols");
    expect(cols.attributes("aria-hidden")).toBe("true");
    expect(cols.findAll("span").map((s) => s.text())).toEqual(["Date", "Post"]);
  });

  it("groups posts under year h2s, newest first, with dated rows", async () => {
    const wrapper = await mountSuspended(WritingIndexView, { props: { posts } });
    expect(wrapper.findAll("h2.db-year").map((h) => h.text())).toEqual(["2026", "2025"]);
    const rows = wrapper.findAll("a.db-row");
    expect(rows.map((r) => r.get("h3").text())).toEqual(["Gamma", "Beta", "Alpha"]);
    expect(rows[0]!.attributes("href")).toBe("/writing/c");
    expect(rows[0]!.get(".db-row__cell").text()).toBe("Date: Mar 12, 2026");
  });

  it("shows 'No posts yet.' and no year headings when empty", async () => {
    const wrapper = await mountSuspended(WritingIndexView, { props: { posts: [] } });
    expect(wrapper.text()).toContain("No posts yet.");
    expect(wrapper.find("h2").exists()).toBe(false);
    expect(wrapper.find("a.db-row").exists()).toBe(false);
    expect(wrapper.find(".db-cols").exists()).toBe(false);
  });
});

describe("departures board post", () => {
  const p = post("writing/c", "Gamma", "2026-03-12");
  const mountPost = (item: WritingCollectionItem) => mountSuspended(PostView, { props: { post: item }, global: { stubs } });

  it("shows Published, Reading time and Tags facts", async () => {
    siblings.value = { prev: null, next: null };
    const wrapper = await mountPost(p);
    expect(wrapper.get("h1 .sr-only").text()).toBe("Gamma");
    expect(wrapper.findAll("dt").map((d) => d.text())).toEqual(["Published", "Reading time", "Tags"]);
    const dd = wrapper.findAll("dd").map((d) => d.text());
    expect(dd[0]).toBe("Mar 12, 2026");
    expect(dd[1]).toMatch(/^\d+ min$/);
    expect(dd[2]).toBe("vue, nuxt");
  });

  it("omits the Tags fact when there are no tags", async () => {
    const wrapper = await mountPost(post("writing/c", "Gamma", "2026-03-12", { tags: [] }));
    expect(wrapper.findAll("dt").map((d) => d.text())).toEqual(["Published", "Reading time"]);
  });

  it("renders prev/next rows with their labels, omitting a null side", async () => {
    siblings.value = { prev: { slug: "old", title: "Old one" }, next: null };
    const one = await mountPost(p);
    const rows = one.findAll("a.db-row");
    expect(rows).toHaveLength(1);
    expect(rows[0]!.attributes("href")).toBe("/writing/old");
    expect(rows[0]!.text()).toContain("Previous post");
    siblings.value = { prev: { slug: "old", title: "Old one" }, next: { slug: "new", title: "New one" } };
    const both = await mountPost(p);
    expect(both.findAll("a.db-row").map((r) => r.text())).toEqual([expect.stringContaining("Previous post"), expect.stringContaining("Next post")]);
  });

  it("shows the toast on a body heading-anchor click, not on the h1", async () => {
    siblings.value = { prev: null, next: null };
    vi.stubGlobal("navigator", { clipboard: { writeText: () => Promise.resolve() } });
    const wrapper = await mountSuspended(PostView, { props: { post: p }, global: { stubs }, attachTo: document.body });
    await wrapper.get("h1").trigger("click");
    expect(wrapper.find(".db-toast").exists()).toBe(false);
    await wrapper.get(".db-article__body h2 a").trigger("click");
    await vi.waitFor(() => expect(wrapper.find(".db-toast").exists()).toBe(true));
    wrapper.unmount();
    vi.unstubAllGlobals();
  });
});

describe("departures board registry (writing)", () => {
  it("registers the writing views", () => {
    expect(THEME_VIEWS["departures-board"].writingIndex).toBeTypeOf("function");
    expect(THEME_VIEWS["departures-board"].post).toBeTypeOf("function");
  });
});
