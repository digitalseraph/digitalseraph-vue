// @vitest-environment nuxt
import { describe, it, expect, beforeEach } from "vitest";
import { createError } from "h3";
import { mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime";
import AboutPage from "~/pages/about.vue";
import WorkIndexPage from "~/pages/work/index.vue";
import WorkDetailPage from "~/pages/work/[slug].vue";
import WritingIndexPage from "~/pages/writing/index.vue";
import PostPage from "~/pages/writing/[slug].vue";

// Each content endpoint answers with `status`: 500 stands for a failed D1 read, 404 for a missing item.
let status = 500;
for (const path of ["/api/content/about", "/api/content/work", "/api/content/work/x", "/api/content/writing", "/api/content/writing/x"]) {
  registerEndpoint(path, () => {
    throw createError({ statusCode: status });
  });
}

const stubs = { ThemedView: { template: "<div class='themed' />" } };

type PageError = { statusCode?: number; fatal?: boolean };

/** The error a page raised while loading (thrown, or shown through Nuxt's error state), or undefined. */
async function loadError(page: object, route: string): Promise<PageError | undefined> {
  try {
    await mountSuspended(page, { route, global: { stubs } });
  } catch (error) {
    return error as PageError;
  }
  return (useError().value as PageError | undefined) ?? undefined;
}

describe("content pages", () => {
  beforeEach(() => {
    clearNuxtData();
    clearError();
    status = 500;
  });

  it.each([
    ["/about", AboutPage],
    ["/work", WorkIndexPage],
    ["/work/x", WorkDetailPage],
    ["/writing", WritingIndexPage],
    ["/writing/x", PostPage],
  ])("%s is a fatal 500 when its content read fails", async (route, page) => {
    expect(await loadError(page, route)).toMatchObject({ statusCode: 500, fatal: true });
  });

  it.each([
    ["/work/x", WorkDetailPage],
    ["/writing/x", PostPage],
  ])("%s is still a 404 for a missing item", async (route, page) => {
    status = 404;
    expect(await loadError(page, route)).toMatchObject({ statusCode: 404 });
  });
});
