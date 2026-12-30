// @vitest-environment nuxt
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import ThemePicker from "~/themes/default/components/ThemePicker.vue";
import { THEME_IDS } from "~/themes/ids";
import { useThemeStore } from "~/stores/theme";

let wrapper: Awaited<ReturnType<typeof mountSuspended>>;

beforeEach(async () => {
  await useThemeStore().switchTheme(null);
  wrapper = await mountSuspended(ThemePicker, { attachTo: document.body });
});
afterEach(() => wrapper.unmount());

const button = () => wrapper.find("button[aria-haspopup='menu']");
const items = () => wrapper.findAll("[role='menuitemradio']");
const key = (el: Element, k: string) =>
  el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));

describe("ThemePicker", () => {
  it("is a closed menu button labelled Theme", () => {
    expect(button().attributes("aria-label")).toBe("Theme");
    expect(button().attributes("aria-expanded")).toBe("false");
    expect(wrapper.find("[role='menu']").exists()).toBe(false);
  });

  it("opens with Enter and focuses the first item", async () => {
    key(button().element, "Enter");
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();
    expect(button().attributes("aria-expanded")).toBe("true");
    expect(items()).toHaveLength(THEME_IDS.length + 1);
    expect(document.activeElement).toBe(items()[0]!.element);
  });

  it("moves with arrows, wraps, and jumps with Home and End", async () => {
    await button().trigger("click");
    await wrapper.vm.$nextTick();
    key(items()[0]!.element, "ArrowDown");
    await wrapper.vm.$nextTick();
    expect(document.activeElement).toBe(items()[1]!.element);
    key(items()[1]!.element, "ArrowUp");
    key(items()[0]!.element, "ArrowUp");
    await wrapper.vm.$nextTick();
    expect(document.activeElement).toBe(items().at(-1)!.element);
    key(items().at(-1)!.element, "Home");
    await wrapper.vm.$nextTick();
    expect(document.activeElement).toBe(items()[0]!.element);
    key(items()[0]!.element, "End");
    await wrapper.vm.$nextTick();
    expect(document.activeElement).toBe(items().at(-1)!.element);
  });

  it("chooses with Space, closes, returns focus and checks the item", async () => {
    await button().trigger("click");
    await wrapper.vm.$nextTick();
    key(items()[0]!.element, "ArrowDown");
    await wrapper.vm.$nextTick();
    key(items()[1]!.element, " ");
    await flushPromises();
    // Living type registers a layout view, so the switch waits on its real import.
    await vi.waitFor(() => expect(useThemeStore().chosen).toBe("living-type"));
    expect(wrapper.find("[role='menu']").exists()).toBe(false);
    expect(document.activeElement).toBe(button().element);
    await button().trigger("click");
    await wrapper.vm.$nextTick();
    expect(items()[1]!.attributes("aria-checked")).toBe("true");
    expect(items()[0]!.attributes("aria-checked")).toBe("false");
  });

  it("Escape closes and returns focus to the button", async () => {
    await button().trigger("click");
    await wrapper.vm.$nextTick();
    key(items()[0]!.element, "Escape");
    await wrapper.vm.$nextTick();
    expect(wrapper.find("[role='menu']").exists()).toBe(false);
    expect(document.activeElement).toBe(button().element);
  });

  it("closes on outside click", async () => {
    await button().trigger("click");
    await wrapper.vm.$nextTick();
    document.body.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    await wrapper.vm.$nextTick();
    expect(wrapper.find("[role='menu']").exists()).toBe(false);
  });

  it("opens upward when placement is up", async () => {
    const up = await mountSuspended(ThemePicker, { props: { placement: "up" }, attachTo: document.body });
    await up.find("button").trigger("click");
    expect(up.find("[role='menu']").classes()).toContain("theme-picker__menu--up");
    up.unmount();
  });
});
