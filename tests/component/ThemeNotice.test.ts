// @vitest-environment nuxt
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import ThemeNotice from "~/components/ThemeNotice.vue";
import { useThemeStore } from "~/stores/theme";

let wrapper: Awaited<ReturnType<typeof mountSuspended>>;
const store = () => useThemeStore();
const status = () => wrapper.get('[role="status"]');
const buttons = () => wrapper.findAll("button").map((button) => button.text());

beforeEach(async () => {
  store().notice = null;
  wrapper = await mountSuspended(ThemeNotice);
  vi.useFakeTimers();
});
afterEach(() => {
  wrapper.unmount();
  store().notice = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function after(ms: number) {
  await vi.advanceTimersByTimeAsync(ms);
}

it("has an empty status from the start, so that a screen reader hears it fill", () => {
  expect(status().text()).toBe("");
  expect(buttons()).toEqual([]);
});

it("says that a theme is loading after 0.4 s, not before", async () => {
  store().notice = { theme: "living-type", state: "loading" };
  await after(399);
  expect(status().text()).toBe("");
  await after(1);
  expect(status().text()).toBe("Loading Living type...");
  expect(buttons()).toEqual([]);
  store().notice = null;
  await after(0);
  expect(status().text()).toBe("");
});

it("says nothing when the theme was quick", async () => {
  store().notice = { theme: "living-type", state: "loading" };
  await after(300);
  store().notice = null;
  await after(1000);
  expect(status().text()).toBe("");
});

it("waits again for the next theme", async () => {
  store().notice = { theme: "living-type", state: "loading" };
  await after(300);
  store().notice = { theme: "departures-board", state: "loading" };
  await after(300);
  expect(status().text()).toBe("");
  await after(100);
  expect(status().text()).toBe("Loading Departures board...");
});

it("says at once that a theme could not load, and offers a reload", async () => {
  const reload = vi.spyOn(store(), "reloadInto").mockImplementation(() => {});
  store().notice = { theme: "living-type", state: "failed" };
  await after(0);
  expect(status().text()).toBe("Living type could not load.");
  expect(buttons()).toEqual(["Reload and try again", "Dismiss"]);
  await wrapper.findAll("button")[0]!.trigger("click");
  expect(reload).toHaveBeenCalledWith("living-type");
});

it("goes away when it is dismissed", async () => {
  store().notice = { theme: "living-type", state: "failed" };
  await after(0);
  await wrapper.findAll("button")[1]!.trigger("click");
  expect(status().text()).toBe("");
  expect(buttons()).toEqual([]);
});

it("also tells about a theme that was loading before it was there itself", async () => {
  store().notice = { theme: "living-type", state: "loading" };
  const later = await mountSuspended(ThemeNotice);
  await after(400);
  expect(later.get('[role="status"]').text()).toBe("Loading Living type...");
  later.unmount();
});

it("hands the focus to the page's content when it is dismissed", async () => {
  const main = document.createElement("main");
  main.id = "main";
  main.tabIndex = -1;
  document.body.append(main);
  store().notice = { theme: "living-type", state: "failed" };
  await after(0);
  await wrapper.findAll("button")[1]!.trigger("click");
  expect(document.activeElement).toBe(main);
  main.remove();
});
