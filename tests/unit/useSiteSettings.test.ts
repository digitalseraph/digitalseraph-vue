// @vitest-environment nuxt
import { THEME_IDS } from "~/themes/ids";
import { describe, it, expect, beforeEach } from "vitest";
import { defineComponent, h } from "vue";
import { createError } from "h3";
import { mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime";
import { useSiteSettings } from "~/composables/useSiteSettings";

const BOARD = { name: "David Miller", title: "Engineer", status: "Open" };
let respond: () => unknown = () => ({ theme: "living-type", board: BOARD });
registerEndpoint("/api/content/site", () => respond());

async function run() {
  let out!: Awaited<ReturnType<typeof useSiteSettings>>;
  await mountSuspended(defineComponent({ async setup() { out = await useSiteSettings(); return () => h("div"); } }));
  return out;
}

describe("useSiteSettings", () => {
  beforeEach(() => clearNuxtData("site"));

  it("returns the API settings", async () => {
    respond = () => ({ theme: "living-type", board: BOARD });
    expect((await run()).value).toEqual({ theme: "living-type", board: BOARD });
  });

  it("falls back to default and no board when the API fails", async () => {
    respond = () => {
      throw createError({ statusCode: 500 });
    };
    expect((await run()).value).toEqual({ theme: "default", themes: [...THEME_IDS], board: null });
    // A real failure stays an error, so the page is not edge-cached.
    expect(useNuxtData("site").data.value ?? null).toBeNull();
    expect(useNuxtApp().payload._errors.site).toBeTruthy();
  });

  // A missing site row is content, not a failure: no error, so the page stays cacheable.
  it("falls back without an error when the site row is missing", async () => {
    respond = () => {
      throw createError({ statusCode: 404 });
    };
    expect((await run()).value).toEqual({ theme: "default", themes: [...THEME_IDS], board: null });
    expect(useNuxtApp().payload._errors.site ?? null).toBeNull();
  });
});
