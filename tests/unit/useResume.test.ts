// @vitest-environment nuxt
import { describe, it, expect, beforeEach } from "vitest";
import { defineComponent, h, type Ref } from "vue";
import { createError } from "h3";
import { mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime";
import { useResume } from "~/composables/useResume";

const mockResume = {
  header: { name: "Test", title: "Test Role", location: "Remote", email: "a@b", github: "x", linkedin: "y" },
  summary: "test summary",
  experience: [],
  education: [],
  certifications: [],
  skills: [],
  contact: { email: "a@b", github: "x", linkedin: "y" },
};
let resume: unknown = mockResume;
registerEndpoint("/api/content/resume", () => {
  if (!resume) throw createError({ statusCode: 404 });
  return resume;
});

async function run(): Promise<ReturnType<typeof useResume>> {
  let out!: ReturnType<typeof useResume>;
  await mountSuspended(
    defineComponent({
      async setup() {
        out = useResume();
        await new Promise((r) => setTimeout(r, 0));
        return () => h("div");
      },
    }),
  );
  return out;
}

async function settled(r: Ref<unknown>) {
  await expect.poll(() => r.value !== undefined).toBe(true);
}

describe("useResume", () => {
  beforeEach(() => {
    clearNuxtData("resume");
  });

  it("returns the parsed resume shape from /api/content/resume", async () => {
    resume = mockResume;
    const r = await run();
    await settled(r);
    expect(r.value?.header.name).toBe("Test");
    expect(r.value?.summary).toBe("test summary");
  });

  it("returns null when the API 404s (no resume row)", async () => {
    resume = null;
    const r = await run();
    await settled(r);
    expect(r.value).toBeNull();
  });
});
