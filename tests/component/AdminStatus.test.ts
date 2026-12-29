// @vitest-environment nuxt
import { describe, expect, it } from "vitest";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import AdminStatus from "~/components/admin/AdminStatus.vue";

describe("AdminStatus", () => {
  it.each([
    ["saved", "Saved"],
    ["unsaved", "Unsaved changes"],
    ["failed", "Save failed"],
    ["conflict", "Changed elsewhere - reload"],
  ] as const)("%s reads %s", async (state, text) => {
    const wrapper = await mountSuspended(AdminStatus, { props: { state } });
    expect(wrapper.find('[role="status"]').text()).toBe(text);
    wrapper.unmount();
  });

  // A live region only announces a change when the element itself stays in the page.
  it("announces a change politely, in the same element", async () => {
    const wrapper = await mountSuspended(AdminStatus, { props: { state: "saved" } });
    const region = wrapper.find('[role="status"]').element;
    expect(region.getAttribute("aria-live")).toBe("polite");
    await wrapper.setProps({ state: "failed" });
    expect(wrapper.find('[role="status"]').element).toBe(region);
    expect(region.textContent).toBe("Save failed");
    wrapper.unmount();
  });
});
