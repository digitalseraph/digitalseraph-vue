import { describe, it, expect, vi, beforeEach } from "vitest";
import { ref } from "vue";
import { mockNuxtImport } from "@nuxt/test-utils/runtime";
import { useContentIndex } from "~/composables/useContentIndex";

const mocks = vi.hoisted(() => ({
  queryCollection: vi.fn(),
  useAsyncData: vi.fn(),
}));

mockNuxtImport("queryCollection", () => mocks.queryCollection);
mockNuxtImport("useAsyncData", () => mocks.useAsyncData);

// Chainable query stub that resolves to `rows` on .all()
function query(rows: unknown[]) {
  const q = {
    select: vi.fn(() => q),
    where: vi.fn(() => q),
    order: vi.fn(() => q),
    all: vi.fn(async () => rows),
  };
  return q;
}

describe("useContentIndex", () => {
  beforeEach(() => {
    mocks.queryCollection.mockReset();
    mocks.useAsyncData.mockReset();
  });

  it("returns empty lists before data resolves", () => {
    mocks.useAsyncData.mockReturnValue({ data: ref(null) });
    const { projects, posts } = useContentIndex();
    expect(projects.value).toEqual([]);
    expect(posts.value).toEqual([]);
  });

  it("registers one 'content-index' key and maps rows to refs", async () => {
    const work = query([{ stem: "work/01-jump", title: "Jump", year: 2023, role: "Lead", stack: [], summary: "s" }]);
    const writing = query([{ stem: "writing/hi", title: "Hi", date: "2026-01-01", excerpt: "e", tags: ["a"] }]);
    mocks.queryCollection.mockImplementation((name: string) => (name === "work" ? work : writing));
    mocks.useAsyncData.mockImplementation((_key: string, fn: () => Promise<unknown>) => ({ data: ref(null), fn }));

    useContentIndex();
    const [key, fn] = mocks.useAsyncData.mock.calls[0]!;
    expect(key).toBe("content-index");
    const result = (await fn()) as { projects: { slug: string }[]; posts: { slug: string }[] };
    expect(result.projects[0]!.slug).toBe("01-jump");
    expect(result.posts[0]!.slug).toBe("hi");
    expect(writing.where).toHaveBeenCalledWith("draft", "=", false);
    expect(work.order).toHaveBeenCalledWith("year", "DESC");
  });
});
