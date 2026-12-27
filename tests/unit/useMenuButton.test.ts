// @vitest-environment nuxt
import { describe, it, expect, vi } from "vitest";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { defineComponent, h, nextTick } from "vue";
import { useMenuButton } from "~/composables/useMenuButton";

const COUNT = 3;

/** `stale` simulates the refs while a page view is still loading: the button ref never set or detached, or no refs set at all. */
async function mountMenu({ stale }: { stale?: "unset" | "detached" | "all-unset" } = {}) {
  const C = defineComponent({
    setup() {
      const m = useMenuButton(() => COUNT);
      const buttonRef = stale === "unset" || stale === "all-unset"
        ? undefined
        : stale === "detached"
          ? () => { m.button.value = document.createElement("button"); }
          : m.button;
      return () =>
        h("div", { ref: stale === "all-unset" ? undefined : m.root }, [
          h("button", { "aria-haspopup": "menu", ref: buttonRef, onKeydown: m.onButtonKey, onClick: () => m.openMenu(0) }),
          m.open.value
            ? h(
                "ul",
                { role: "menu" },
                Array.from({ length: COUNT }, (_, i) =>
                  h("li", {
                    tabindex: -1,
                    ref: (el: unknown) => { if (el) m.itemEls.value[i] = el as HTMLElement; },
                    onKeydown: (e: KeyboardEvent) => m.onItemKey(e, i),
                  }),
                ),
              )
            : null,
        ]);
    },
  });
  const wrapper = await mountSuspended(C, { attachTo: document.body });
  return wrapper;
}

const key = (el: Element, k: string) =>
  el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));

describe("useMenuButton", () => {
  it("ArrowDown on the button opens and focuses item 0", async () => {
    const w = await mountMenu();
    key(w.find("button").element, "ArrowDown");
    await nextTick();
    await nextTick();
    expect(document.activeElement).toBe(w.findAll("li")[0]!.element);
    w.unmount();
  });

  it("ArrowUp on item 0 wraps to the last item", async () => {
    const w = await mountMenu();
    key(w.find("button").element, "ArrowDown");
    await nextTick();
    await nextTick();
    key(w.findAll("li")[0]!.element, "ArrowUp");
    expect(document.activeElement).toBe(w.findAll("li")[COUNT - 1]!.element);
    w.unmount();
  });

  it("Escape closes and refocuses the button", async () => {
    const w = await mountMenu();
    key(w.find("button").element, "ArrowDown");
    await nextTick();
    await nextTick();
    key(w.findAll("li")[0]!.element, "Escape");
    await nextTick();
    expect(w.find("ul").exists()).toBe(false);
    expect(document.activeElement).toBe(w.find("button").element);
    w.unmount();
  });

  it.each(["unset", "detached", "all-unset"] as const)("Escape refocuses the trigger when the refs are %s", async (stale) => {
    const w = await mountMenu({ stale });
    key(w.find("button").element, "ArrowDown");
    await nextTick();
    await nextTick();
    key(w.findAll("li")[0]!.element, "Escape");
    await nextTick();
    expect(document.activeElement).toBe(w.find("button").element);
    w.unmount();
  });

  it("Tab closes without refocusing the button", async () => {
    const w = await mountMenu();
    key(w.find("button").element, "ArrowDown");
    await nextTick();
    await nextTick();
    key(w.findAll("li")[0]!.element, "Tab");
    await nextTick();
    expect(w.find("ul").exists()).toBe(false);
    expect(document.activeElement).not.toBe(w.find("button").element);
    w.unmount();
  });

  it("pointerdown outside closes without refocusing the button", async () => {
    const w = await mountMenu();
    key(w.find("button").element, "ArrowDown");
    await nextTick();
    await nextTick();
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    await nextTick();
    expect(w.find("ul").exists()).toBe(false);
    expect(document.activeElement).not.toBe(w.find("button").element);
    w.unmount();
  });

  it("unmount removes the document listener", async () => {
    const remove = vi.spyOn(document, "removeEventListener");
    const w = await mountMenu();
    key(w.find("button").element, "ArrowDown");
    await nextTick();
    w.unmount();
    expect(remove).toHaveBeenCalledWith("pointerdown", expect.any(Function));
    remove.mockRestore();
  });
});
