// @vitest-environment nuxt
import { flushPromises } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { defineComponent, h, ref } from "vue";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { useHashPosition } from "~/composables/useHashPosition";

// The router's own scroll and the browser's are covered by the e2e tests of the section links.
const isThere = ref(false);
const Page = defineComponent({
  setup() {
    useHashPosition(isThere);
    return () => [h("h2", { id: "work" }, "Work"), h("h2", { id: "writing" }, "Writing")];
  },
});

const reached: string[] = [];
let wrapper: Awaited<ReturnType<typeof mountSuspended<typeof Page>>>;
async function open(route: string) {
  wrapper = await mountSuspended(Page, { attachTo: document.body, route });
  for (const { element } of wrapper.findAll("h2")) {
    // Out of place, so that a scroll counts as the author's.
    vi.spyOn(element, "getBoundingClientRect").mockReturnValue(new DOMRect(0, -500, 10, 10));
    vi.spyOn(element, "scrollIntoView").mockImplementation(() => void reached.push(element.id));
  }
}
async function arrive() {
  isThere.value = true;
  await flushPromises();
}

afterEach(() => {
  wrapper.unmount();
  isThere.value = false;
  reached.length = 0;
  vi.restoreAllMocks();
});

it("goes to the heading of the hash", async () => {
  await open("/admin#writing");
  await arrive();
  expect(reached).toEqual(["writing"]);
});

it("stays where the author has scrolled", async () => {
  await open("/admin#writing");
  window.dispatchEvent(new Event("scroll"));
  await arrive();
  expect(reached).toEqual([]);
});

it("goes to a heading asked for after a scroll, also when that moved nothing", async () => {
  await open("/admin#work");
  window.dispatchEvent(new Event("scroll"));
  await useRouter().push("/admin#writing");
  await arrive();
  expect(reached).toEqual(["writing"]);
});

it("does nothing without a hash", async () => {
  await open("/admin");
  await arrive();
  expect(reached).toEqual([]);
});
