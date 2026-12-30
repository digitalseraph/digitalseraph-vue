// @vitest-environment nuxt
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { beforeEach, describe, expect, it } from "vitest";
import { useThemeStore } from "~/stores/theme";
import DbThemePicker from "~/themes/departures-board/components/DbThemePicker.vue";
import DefaultThemePicker from "~/themes/default/components/ThemePicker.vue";
import HwThemePicker from "~/themes/hands-on/components/HwThemePicker.vue";
import LtThemePicker from "~/themes/living-type/components/LtThemePicker.vue";

const PICKERS = { "default": DefaultThemePicker, "living-type": LtThemePicker, "departures-board": DbThemePicker, "hands-on": HwThemePicker };

describe.each(Object.entries(PICKERS))("the %s theme picker", (_name, Picker) => {
  beforeEach(() => useThemeStore().$reset());

  it("lists what the site offers", async () => {
    useThemeStore().initName("default", ["default", "reading"]);
    const wrapper = await mountSuspended(Picker);
    await wrapper.get("button").trigger("click");
    expect(wrapper.findAll("[role=menuitemradio]").map((item) => item.text().replace(/^\W+/, ""))).toEqual(["Default", "Reading", "Use site default"]);
    wrapper.unmount();
  });

  it("is not there when the site offers one theme", async () => {
    useThemeStore().initName("default", ["default"]);
    const wrapper = await mountSuspended(Picker);
    expect(wrapper.find("button").exists()).toBe(false);
    wrapper.unmount();
  });
});
