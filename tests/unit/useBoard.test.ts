// @vitest-environment nuxt
import { describe, it, expect, beforeEach } from "vitest";
import { defineComponent, h } from "vue";
import { mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime";
import { useBoard } from "~/composables/useBoard";

const BOARD = { name: "David Miller", title: "Engineer", status: "Open" };
let board: typeof BOARD | null = BOARD;
registerEndpoint("/api/content/site", () => ({ theme: "default", board }));

async function run() {
  let out!: Awaited<ReturnType<typeof useBoard>>;
  await mountSuspended(defineComponent({ async setup() { out = await useBoard(); return () => h("div"); } }));
  return out;
}

describe("useBoard", () => {
  beforeEach(() => clearNuxtData("site-board"));

  it("returns the board from /api/content/site", async () => {
    board = BOARD;
    expect((await run()).value).toEqual(BOARD);
    expect(useNuxtData("site-board").data.value).toBeTruthy();
  });

  it("returns null when the site has no board", async () => {
    board = null;
    expect((await run()).value).toBeNull();
  });
});
