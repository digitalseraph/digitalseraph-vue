// @vitest-environment nuxt
import { describe, it, expect, vi, afterEach } from "vitest";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { defineComponent, h, nextTick, ref } from "vue";
import { useMenuDialog } from "~/composables/useMenuDialog";

/** `stale` leaves the template ref unset, as while a page view is still loading. */
async function mountDialog({ stale = false }: { stale?: boolean } = {}) {
  const isOpen = ref(false);
  const close = vi.fn(() => { isOpen.value = false; });
  const C = defineComponent({
    setup() {
      const { panel, panelId } = useMenuDialog(() => isOpen.value, close);
      return () =>
        h("div", [
          h("button", { id: "trigger" }),
          isOpen.value
            ? h("div", { id: panelId, ref: stale ? undefined : panel, role: "dialog" }, [
                h("a", { href: "#a", id: "first" }),
                h("a", { href: "#b", id: "last" }),
              ])
            : null,
        ]);
    },
  });
  const wrapper = await mountSuspended(C, { attachTo: document.body });
  const open = async () => {
    (document.getElementById("trigger") as HTMLElement).focus();
    isOpen.value = true;
    await nextTick();
    await nextTick();
  };
  return { wrapper, isOpen, close, open };
}

const key = (k: string, init: KeyboardEventInit = {}) =>
  window.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...init }));

afterEach(() => {
  document.documentElement.style.overflow = "";
});

describe("useMenuDialog", () => {
  it("focuses the first link and locks scroll on open", async () => {
    const { wrapper, open } = await mountDialog();
    await open();
    expect(document.activeElement).toBe(document.getElementById("first"));
    expect(document.documentElement.style.overflow).toBe("hidden");
    wrapper.unmount();
  });

  it("wraps Shift+Tab on the first link to the last", async () => {
    const { wrapper, open } = await mountDialog();
    await open();
    key("Tab", { shiftKey: true });
    expect(document.activeElement).toBe(document.getElementById("last"));
    wrapper.unmount();
  });

  it("wraps Tab on the last link to the first", async () => {
    const { wrapper, open } = await mountDialog();
    await open();
    document.getElementById("last")!.focus();
    key("Tab");
    expect(document.activeElement).toBe(document.getElementById("first"));
    wrapper.unmount();
  });

  it("still wraps Tab through the id when the template ref is unset", async () => {
    const { wrapper, open } = await mountDialog({ stale: true });
    await open();
    expect(document.activeElement).toBe(document.getElementById("first"));
    key("Tab", { shiftKey: true });
    expect(document.activeElement).toBe(document.getElementById("last"));
    wrapper.unmount();
  });

  it("calls close on Escape", async () => {
    const { wrapper, open, close } = await mountDialog();
    await open();
    key("Escape");
    expect(close).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it("calls close on a route change while open", async () => {
    const { wrapper, open, close } = await mountDialog();
    await open();
    await navigateTo("/writing");
    await nextTick();
    expect(close).toHaveBeenCalled();
    wrapper.unmount();
  });

  describe("when the viewport reaches 768px", () => {
    const original = window.matchMedia;
    afterEach(() => { window.matchMedia = original; });

    it("calls close", async () => {
      let onChange: ((e: { matches: boolean }) => void) | undefined;
      window.matchMedia = vi.fn(() => ({
        matches: false,
        addEventListener: (_: string, cb: typeof onChange) => (onChange = cb),
        removeEventListener: () => (onChange = undefined),
      })) as never;
      const { wrapper, open, close } = await mountDialog();
      await open();
      onChange!({ matches: true });
      expect(close).toHaveBeenCalledTimes(1);
      wrapper.unmount();
    });

    it("does not throw when matchMedia is unavailable", async () => {
      window.matchMedia = undefined as never;
      const { wrapper, open } = await mountDialog();
      await open();
      expect(document.documentElement.style.overflow).toBe("hidden");
      wrapper.unmount();
    });
  });

  it("restores overflow and focus and removes listeners on close", async () => {
    const remove = vi.spyOn(window, "removeEventListener");
    const { wrapper, open, isOpen, close } = await mountDialog();
    await open();
    isOpen.value = false;
    await nextTick();
    expect(document.documentElement.style.overflow).toBe("");
    expect(document.activeElement).toBe(document.getElementById("trigger"));
    expect(remove).toHaveBeenCalledWith("keydown", expect.any(Function));
    key("Escape");
    expect(close).not.toHaveBeenCalled();
    remove.mockRestore();
    wrapper.unmount();
  });

  it("releases the scroll lock on unmount while open", async () => {
    const { wrapper, open } = await mountDialog();
    await open();
    wrapper.unmount();
    expect(document.documentElement.style.overflow).toBe("");
  });
});
