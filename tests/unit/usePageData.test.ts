// @vitest-environment nuxt
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { usePageData } from "~/composables/usePageData";

const load = vi.fn<() => Promise<string>>();
const Page = defineComponent({
  async setup() {
    const { data, error } = await usePageData("page-data-test", load);
    return () => h("p", error.value ? "failed" : data.value);
  },
});

/** Mounts the page as a visit or a theme switch does, and gives its text. */
async function show(): Promise<string> {
  const page = await mountSuspended(Page, { route: false });
  const text = page.text();
  page.unmount();
  await flushPromises(); // Nuxt drops the data of an unmounted page a tick later
  return text;
}

beforeEach(async () => {
  clearNuxtData();
  await useRouter().push("/work/one");
  let count = 0;
  load.mockReset().mockImplementation(async () => `load ${++count}`);
});
afterEach(() => vi.restoreAllMocks());

it("keeps the data when the page is mounted again during the same visit", async () => {
  expect(await show()).toBe("load 1");
  expect(await show()).toBe("load 1");
  expect(load).toHaveBeenCalledOnce();
});

it("still has the data after a jump to a heading of the same page", async () => {
  await show();
  await useRouter().push("/work/one#auth");
  expect(await show()).toBe("load 1");
});

it("loads again when the visitor comes back from another page", async () => {
  await show();
  await useRouter().push("/about");
  await useRouter().push("/work/one");
  expect(await show()).toBe("load 2");
});

it("tries again after a failed load, also during the same visit", async () => {
  load.mockRejectedValueOnce(new Error("offline"));
  expect(await show()).toBe("failed");
  expect(await show()).toBe("load 1");
});

it("does not bring back the data of an earlier visit when this visit's load failed", async () => {
  await show();
  await useRouter().push("/about");
  await useRouter().push("/work/one");
  load.mockRejectedValueOnce(new Error("offline"));
  expect(await show()).toBe("failed");
  expect(await show()).toBe("load 2");
});

it("does not take an older visit's data for this visit's when a load was cut off", async () => {
  expect(await show()).toBe("load 1");
  await useRouter().push("/about");
  await useRouter().push("/work/one");
  // The page goes, as in a theme switch, while its load still runs.
  let answer!: (value: string) => void;
  load.mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
  const scope = defineComponent({ setup: () => { void usePageData("page-data-test", load); return () => h("p"); } });
  const page = await mountSuspended(scope, { route: false });
  page.unmount();
  answer("too late");
  await flushPromises();
  expect(await show()).toBe("load 2");
});
