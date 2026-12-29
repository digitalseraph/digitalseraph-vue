// @vitest-environment nuxt
import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent } from "vue";
import { useReadOnlyPage } from "~/composables/useReadOnlyPage";

const seen = vi.fn<(event: Event) => void>();
const Page = defineComponent({
  setup() {
    useReadOnlyPage();
    return { seen };
  },
  template: '<a href="/work" @click="seen" @auxclick="seen" @keydown="seen" @dragstart="seen">Work</a>',
});
let wrapper: ReturnType<typeof mount>;

/** Sends an event to the link. True when the browser would still do its own part, such as following the link. */
function send(event: Event): boolean {
  wrapper.element.dispatchEvent(event);
  return !event.defaultPrevented;
}
const options = { bubbles: true, cancelable: true };

beforeEach(() => {
  wrapper = mount(Page, { attachTo: document.body });
  window.addEventListener("keydown", seen);
});
afterEach(() => {
  wrapper.unmount();
  window.removeEventListener("keydown", seen);
  seen.mockReset();
});

describe("useReadOnlyPage", () => {
  it.each(["click", "auxclick", "submit", "dragstart", "dragover", "drop"])("stops a %s before the page or the browser acts on it", (type) => {
    window.addEventListener(type, seen);
    expect(send(new Event(type, options))).toBe(false);
    window.removeEventListener(type, seen);
    expect(seen).not.toHaveBeenCalled();
  });

  it("tells the browser that nothing can be dropped here, a link included", () => {
    const dataTransfer = { types: ["text/uri-list"], dropEffect: "copy" };
    send(Object.assign(new Event("dragover", options), { dataTransfer }));
    expect(dataTransfer.dropEffect).toBe("none");
  });

  it.each(["k", "j", "ArrowRight", "ArrowDown", "Enter", "PageDown", " ", "Tab"])(
    "keeps the key %j from the page's shortcuts, and leaves it to the browser for scrolling and focus",
    (key) => {
      expect(send(new KeyboardEvent("keydown", { key, ctrlKey: key === "k", ...options }))).toBe(true);
      expect(seen).not.toHaveBeenCalled();
    },
  );

  it.each(["wheel", "touchstart", "touchmove", "pointerdown"])("leaves %s alone", (type) => {
    window.addEventListener(type, seen);
    expect(send(new Event(type, options))).toBe(true);
    window.removeEventListener(type, seen);
    expect(seen).toHaveBeenCalledOnce();
  });

  it("stops when the component is gone", () => {
    const { element } = wrapper;
    wrapper.unmount();
    document.body.append(element);
    const event = new Event("click", options);
    element.dispatchEvent(event);
    element.remove();
    expect(event.defaultPrevented).toBe(false);
  });
});
