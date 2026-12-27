// @vitest-environment nuxt
import { describe, it, expect, beforeEach } from "vitest";
import { defineComponent, h } from "vue";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { useEntrance } from "~/composables/useEntrance";
import type { ThemeId } from "~/themes/ids";

/** Mounts a component calling useEntrance and reports `enter` as seen at setup. */
async function run(theme: ThemeId) {
  let enter!: Readonly<{ value: boolean }>;
  let atSetup = false;
  await mountSuspended(
    defineComponent({
      setup() {
        enter = useEntrance(theme).enter;
        atSetup = enter.value;
        return () => h("div");
      },
    }),
  );
  return { atSetup, enter };
}

describe("useEntrance", () => {
  beforeEach(() => clearNuxtState("entrance-played"));

  it("is true on first mount of a theme and false afterwards", async () => {
    const first = await run("living-type");
    expect(first.atSetup).toBe(true);
    expect(first.enter.value).toBe(true); // stays stable after mount, so the render does not flip
    expect((await run("living-type")).atSetup).toBe(false);
  });

  it("tracks each theme separately", async () => {
    await run("living-type");
    expect((await run("departures-board")).atSetup).toBe(true);
    expect((await run("living-type")).atSetup).toBe(false);
  });
});
