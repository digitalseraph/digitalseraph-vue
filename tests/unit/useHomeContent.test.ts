// @vitest-environment nuxt
import { describe, it, expect, beforeEach } from "vitest";
import { defineComponent, h } from "vue";
import { getQuery } from "h3";
import { mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime";
import { useFeaturedWork, useRecentPosts } from "~/composables/useHomeContent";

// The API lists work newest first.
registerEndpoint("/api/content/work", () => [
  { stem: "work/c", year: 2025, featured: true },
  { stem: "work/b", year: 2024, featured: false },
  { stem: "work/a", year: 2023, featured: true },
]);
let limits: unknown[] = [];
registerEndpoint("/api/content/writing", (event) => {
  limits.push(getQuery(event).limit);
  return [{ stem: "writing/new" }, { stem: "writing/old" }];
});

async function run<T>(fn: () => Promise<T>): Promise<T> {
  let out!: T;
  await mountSuspended(defineComponent({ async setup() { out = await fn(); return () => h("div"); } }));
  return out;
}

describe("home content", () => {
  beforeEach(() => {
    clearNuxtData();
    limits = [];
  });

  it("useFeaturedWork returns only featured, newest first", async () => {
    const work = await run(() => useFeaturedWork());
    expect(work.value.map((w) => w.stem)).toEqual(["work/c", "work/a"]);
    expect(useNuxtData("featured-work").data.value).toBeTruthy();
  });

  it("useRecentPosts asks the API for `limit` posts under the 'writing-teaser' key", async () => {
    const posts = await run(() => useRecentPosts(2));
    expect(limits).toEqual(["2"]);
    expect(posts.value.map((p) => p.stem)).toEqual(["writing/new", "writing/old"]);
    expect(useNuxtData("writing-teaser").data.value).toBeTruthy();
  });
});
