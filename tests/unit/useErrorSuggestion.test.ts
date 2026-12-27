// @vitest-environment nuxt
import { describe, it, expect, vi } from "vitest";
import { computed } from "vue";
import { mockNuxtImport } from "@nuxt/test-utils/runtime";
import { useErrorSuggestion } from "~/composables/useErrorSuggestion";

const mocks = vi.hoisted(() => ({ clearError: vi.fn(), useContentIndex: vi.fn() }));

mockNuxtImport("clearError", () => mocks.clearError);
mockNuxtImport("useContentIndex", () => mocks.useContentIndex);
vi.mock("vue-router", async (orig) => ({
  ...(await orig<typeof import("vue-router")>()),
  useRoute: () => ({ fullPath: "/wrk" }),
}));

mocks.useContentIndex.mockReturnValue({ projects: computed(() => []), posts: computed(() => []) });

describe("useErrorSuggestion", () => {
  it("suggests /work for /wrk", () => {
    const { suggestion } = useErrorSuggestion();
    expect(suggestion.value?.path).toBe("/work");
  });

  it("clears the error with a redirect on a plain click", () => {
    const { onLinkClick } = useErrorSuggestion();
    const e = new MouseEvent("click", { button: 0, cancelable: true });
    onLinkClick(e, "/work");
    expect(e.defaultPrevented).toBe(true);
    expect(mocks.clearError).toHaveBeenCalledWith({ redirect: "/work" });
  });

  it("does not prevent a modified click", () => {
    mocks.clearError.mockClear();
    const { onLinkClick } = useErrorSuggestion();
    const e = new MouseEvent("click", { button: 0, ctrlKey: true, cancelable: true });
    onLinkClick(e, "/work");
    expect(e.defaultPrevented).toBe(false);
    expect(mocks.clearError).not.toHaveBeenCalled();
  });
});
