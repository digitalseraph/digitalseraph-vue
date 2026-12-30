// @vitest-environment nuxt
import { describe, it, expect, beforeEach } from "vitest";
import { defineComponent, h } from "vue";
import { createError } from "h3";
import { mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime";
import { useAboutSummary } from "~/composables/useAboutSummary";

let about: Record<string, unknown> | null = null;
registerEndpoint("/api/content/about", () => {
  if (!about) throw createError({ statusCode: 404 });
  return about;
});

async function run() {
  let out!: Awaited<ReturnType<typeof useAboutSummary>>;
  await mountSuspended(defineComponent({ async setup() { out = await useAboutSummary(); return () => h("div"); } }));
  return out;
}

describe("useAboutSummary", () => {
  beforeEach(() => clearNuxtData("about-summary"));

  it("returns the about summary and keeps the body out of the payload", async () => {
    about = { title: "About", summary: "Lead copy.", portrait: { src: "/p.webp", alt: "Me" }, body: { type: "minimark", value: [] } };
    expect((await run()).value).toBe("Lead copy.");
    expect(useNuxtData("about-summary").data.value).toEqual({ summary: "Lead copy.", portrait: { src: "/p.webp", alt: "Me" } });
  });

  it("returns an empty string when there is no about row", async () => {
    about = null;
    expect((await run()).value).toBe("");
    // A missing row is content, not a failure: no payload error, so the home page stays cacheable.
    expect(useNuxtApp().payload._errors["about-summary"] ?? null).toBeNull();
  });
});
