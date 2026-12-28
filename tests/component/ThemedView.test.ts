// @vitest-environment nuxt
import { afterEach, describe, expect, it } from "vitest";
import { defineComponent, h, type Component } from "vue";
import { flushPromises, type VueWrapper } from "@vue/test-utils";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import ThemedView from "~/components/ThemedView.vue";
import { __setThemeViewsForTest } from "~/themes/registry";
import { useThemeStore } from "~/stores/theme";

// Real dynamic imports yield ES modules; Vue only unwraps `default` from those.
const view = (label: string) =>
  defineComponent({
    render() {
      return h("div", { class: "stub" }, [label, this.$slots.default?.()]);
    },
  });

const esm = (component: Component) => ({ __esModule: true as const, default: component });

let mounted: VueWrapper | undefined;

afterEach(() => {
  // Unmount before resetting, so the view computed never sees an empty registry.
  mounted?.unmount();
  __setThemeViewsForTest(null);
  useThemeStore().activate("default");
});

describe("ThemedView", () => {
  const register = () =>
    __setThemeViewsForTest({
      default: { home: () => Promise.resolve(esm(view("default home"))) },
      "living-type": { home: () => Promise.resolve(esm(view("living home"))) },
      "departures-board": {},
    });

  it("renders the default view and passes attrs and slots through", async () => {
    register();
    const wrapper = (mounted = await mountSuspended(ThemedView, {
      props: { name: "home", id: "x" },
      slots: { default: () => "slotted" },
    }));
    await flushPromises();
    expect(wrapper.text()).toContain("default home");
    expect(wrapper.text()).toContain("slotted");
    expect(wrapper.find(".stub").attributes("id")).toBe("x");
  });

  // The Worker bundle's lazy chunks resolve to plain { default } objects, not tagged ES modules.
  it("renders a view whose module is a plain object with a default export", async () => {
    __setThemeViewsForTest({
      default: { home: () => Promise.resolve({ default: view("plain home") }) },
      "living-type": {},
      "departures-board": {},
    });
    const wrapper = (mounted = await mountSuspended(ThemedView, { props: { name: "home" } }));
    await flushPromises();
    expect(wrapper.text()).toContain("plain home");
  });

  it("switches to the active theme's view", async () => {
    register();
    const wrapper = (mounted = await mountSuspended(ThemedView, { props: { name: "home" } }));
    await flushPromises();
    useThemeStore().activate("living-type");
    await flushPromises();
    expect(wrapper.text()).toContain("living home");
  });
});
