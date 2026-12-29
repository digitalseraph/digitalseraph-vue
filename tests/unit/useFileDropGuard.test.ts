// @vitest-environment nuxt
import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { defineComponent } from "vue";
import { useFileDropGuard } from "~/composables/useFileDropGuard";

const Guarded = defineComponent({
  setup: () => useFileDropGuard(),
  template: "<p />",
});
let wrapper: ReturnType<typeof mount>;
afterEach(() => wrapper.unmount());

function send(name: string, types: string[]) {
  const dataTransfer = { types, dropEffect: "copy" };
  const event = Object.assign(new Event(name, { bubbles: true, cancelable: true }), { dataTransfer });
  document.body.dispatchEvent(event);
  return { isStopped: event.defaultPrevented, dropEffect: dataTransfer.dropEffect };
}

describe("useFileDropGuard", () => {
  it("keeps the browser from opening a file dropped anywhere on the page", () => {
    wrapper = mount(Guarded);
    expect(send("dragover", ["Files"])).toEqual({ isStopped: true, dropEffect: "none" });
    expect(send("drop", ["Files"]).isStopped).toBe(true);
  });

  it("leaves other drags alone, such as text or a list item", () => {
    wrapper = mount(Guarded);
    expect(send("dragover", ["text/plain"])).toEqual({ isStopped: false, dropEffect: "copy" });
    expect(send("drop", ["text/plain"]).isStopped).toBe(false);
  });

  it("leaves a drag to an element that takes it", () => {
    wrapper = mount(Guarded);
    const take = (event: Event) => event.preventDefault();
    document.body.addEventListener("dragover", take);
    expect(send("dragover", ["Files"]).dropEffect).toBe("copy");
    document.body.removeEventListener("dragover", take);
  });

  it("stops when the component is gone", () => {
    wrapper = mount(Guarded);
    wrapper.unmount();
    expect(send("drop", ["Files"]).isStopped).toBe(false);
  });
});
