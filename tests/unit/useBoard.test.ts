import { describe, it, expect, vi, beforeEach } from "vitest";
import { ref } from "vue";
import { mockNuxtImport } from "@nuxt/test-utils/runtime";
import { useBoard } from "~/composables/useBoard";

const mocks = vi.hoisted(() => ({ queryCollection: vi.fn(), useAsyncData: vi.fn() }));
mockNuxtImport("queryCollection", () => mocks.queryCollection);
mockNuxtImport("useAsyncData", () => mocks.useAsyncData);

const BOARD = { name: "David Miller", title: "Engineer", status: "Open" };

describe("useBoard", () => {
  beforeEach(() => {
    mocks.queryCollection.mockReset();
    mocks.useAsyncData.mockReset();
  });

  it("returns the board of the site row", async () => {
    mocks.useAsyncData.mockResolvedValue({ data: ref({ board: BOARD }) });
    expect((await useBoard()).value).toEqual(BOARD);
  });

  it("returns null when there is no site row", async () => {
    mocks.useAsyncData.mockResolvedValue({ data: ref(null) });
    expect((await useBoard()).value).toBeNull();
  });

  it("queries the site collection under the 'site-board' key", async () => {
    const q = { first: vi.fn(async () => null) };
    mocks.queryCollection.mockReturnValue(q);
    mocks.useAsyncData.mockImplementation(() => ({ data: ref(null) }));
    await useBoard();
    const [key, fn] = mocks.useAsyncData.mock.calls[0]!;
    expect(key).toBe("site-board");
    await fn();
    expect(mocks.queryCollection).toHaveBeenCalledWith("site");
    expect(q.first).toHaveBeenCalled();
  });
});
