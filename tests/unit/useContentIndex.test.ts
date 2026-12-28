// @vitest-environment nuxt
import { describe, it, expect, beforeEach } from "vitest";
import { defineComponent, h } from "vue";
import { mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime";
import { useContentIndex } from "~/composables/useContentIndex";

registerEndpoint("/api/content/refs", () => ({
  projects: [{ stem: "work/01-jump", title: "Jump", year: 2023, role: "Lead", stack: [], summary: "s" }],
  posts: [{ stem: "writing/hi", title: "Hi", date: "2026-01-01", excerpt: "e", tags: ["a"] }],
}));

async function run() {
  let out!: ReturnType<typeof useContentIndex>;
  await mountSuspended(defineComponent({ setup() { out = useContentIndex(); return () => h("div"); } }));
  return out;
}

describe("useContentIndex", () => {
  beforeEach(() => clearNuxtData("content-index"));

  it("returns empty lists before data resolves", async () => {
    const { projects, posts } = await run();
    expect(Array.isArray(projects.value)).toBe(true);
    expect(Array.isArray(posts.value)).toBe(true);
  });

  it("maps /api/content/refs rows to slugged refs under the 'content-index' key", async () => {
    const { projects, posts } = await run();
    await expect.poll(() => projects.value.length).toBe(1);
    expect(projects.value[0]).toEqual({ slug: "01-jump", title: "Jump", year: 2023, role: "Lead", stack: [], summary: "s" });
    expect(posts.value[0]).toEqual({ slug: "hi", title: "Hi", date: "2026-01-01", excerpt: "e", tags: ["a"] });
    expect(useNuxtData("content-index").data.value).toBeTruthy();
  });
});
