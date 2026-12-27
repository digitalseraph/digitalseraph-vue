// @vitest-environment nuxt
import { describe, it, expect, vi } from "vitest";
import { computed, defineComponent, h } from "vue";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { useProjectSiblings, usePostSiblings } from "~/composables/useSiblings";
import type { WorkCollectionItem, WritingCollectionItem } from "@nuxt/content";

const mocks = vi.hoisted(() => ({ useContentIndex: vi.fn() }));
mockNuxtImport("useContentIndex", () => mocks.useContentIndex);

// Index order: projects newest first (year DESC), posts newest first (date DESC).
mocks.useContentIndex.mockReturnValue({
  projects: computed(() => [
    { slug: "new", title: "New" },
    { slug: "mid", title: "Mid" },
    { slug: "old", title: "Old" },
  ]),
  posts: computed(() => [
    { slug: "c", title: "C", date: "2026-03-01" },
    { slug: "b", title: "B", date: "2026-02-01" },
    { slug: "a", title: "A", date: "2026-01-01" },
  ]),
});

async function run<T>(fn: () => T): Promise<T> {
  let out!: T;
  await mountSuspended(defineComponent({ setup() { out = fn(); return () => h("div"); } }));
  return out;
}

const project = (slug: string) => ({ stem: `work/${slug}` }) as WorkCollectionItem;
const post = (slug: string) => ({ stem: `writing/${slug}` }) as WritingCollectionItem;

describe("useProjectSiblings", () => {
  it("middle project: prev is the older, next the newer", async () => {
    const s = await run(() => useProjectSiblings(() => project("mid")));
    expect(s.value).toEqual({ prev: { slug: "old", title: "Old" }, next: { slug: "new", title: "New" } });
  });

  it("ends have null neighbours", async () => {
    const first = await run(() => useProjectSiblings(() => project("new")));
    const last = await run(() => useProjectSiblings(() => project("old")));
    expect(first.value.next).toBeNull();
    expect(last.value.prev).toBeNull();
  });
});

describe("usePostSiblings", () => {
  it("middle post: prev is the older, next the newer", async () => {
    const s = await run(() => usePostSiblings(() => post("b")));
    expect(s.value).toEqual({ prev: { slug: "a", title: "A" }, next: { slug: "c", title: "C" } });
  });

  it("ends have null neighbours", async () => {
    const newest = await run(() => usePostSiblings(() => post("c")));
    const oldest = await run(() => usePostSiblings(() => post("a")));
    expect(newest.value.next).toBeNull();
    expect(oldest.value.prev).toBeNull();
  });
});
