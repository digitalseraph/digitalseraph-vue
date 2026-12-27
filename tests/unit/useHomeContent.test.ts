import { describe, it, expect, vi, beforeEach } from "vitest";
import { ref } from "vue";
import { mockNuxtImport } from "@nuxt/test-utils/runtime";
import { useFeaturedWork, useRecentPosts } from "~/composables/useHomeContent";

const mocks = vi.hoisted(() => ({ queryCollection: vi.fn(), useAsyncData: vi.fn() }));
mockNuxtImport("queryCollection", () => mocks.queryCollection);
mockNuxtImport("useAsyncData", () => mocks.useAsyncData);

function query(rows: unknown[]) {
  const q = {
    where: vi.fn(() => q),
    order: vi.fn(() => q),
    limit: vi.fn(() => q),
    all: vi.fn(async () => rows),
  };
  return q;
}

describe("home content", () => {
  beforeEach(() => {
    mocks.queryCollection.mockReset();
    mocks.useAsyncData.mockReset();
  });

  it("useRecentPosts returns [] when the query resolves empty", async () => {
    mocks.useAsyncData.mockResolvedValue({ data: ref([]) });
    expect((await useRecentPosts()).value).toEqual([]);
  });

  it("useRecentPosts returns [] while data is null", async () => {
    mocks.useAsyncData.mockResolvedValue({ data: ref(null) });
    expect((await useRecentPosts()).value).toEqual([]);
  });

  it("useRecentPosts uses the 'writing-teaser' key and limit", async () => {
    const q = query([]);
    mocks.queryCollection.mockReturnValue(q);
    mocks.useAsyncData.mockImplementation(() => ({ data: ref([]) }));
    await useRecentPosts(2);
    const [key, fn] = mocks.useAsyncData.mock.calls[0]!;
    expect(key).toBe("writing-teaser");
    await fn();
    expect(q.where).toHaveBeenCalledWith("draft", "=", false);
    expect(q.limit).toHaveBeenCalledWith(2);
  });

  it("awaits useAsyncData before returning", async () => {
    let resolved = false;
    mocks.useAsyncData.mockReturnValue(
      new Promise((res) => setTimeout(() => { resolved = true; res({ data: ref([{ id: 1 }]) }); }, 5)),
    );
    const posts = await useRecentPosts();
    expect(resolved).toBe(true);
    expect(posts.value).toEqual([{ id: 1 }]);
  });

  it("useFeaturedWork uses the 'featured-work' key and featured filter", async () => {
    const q = query([]);
    mocks.queryCollection.mockReturnValue(q);
    mocks.useAsyncData.mockImplementation(() => ({ data: ref(null) }));
    expect((await useFeaturedWork()).value).toEqual([]);
    const [key, fn] = mocks.useAsyncData.mock.calls[0]!;
    expect(key).toBe("featured-work");
    await fn();
    expect(q.where).toHaveBeenCalledWith("featured", "=", true);
    expect(q.order).toHaveBeenCalledWith("year", "DESC");
  });
});
