// @vitest-environment nuxt
import { afterEach, describe, expect, it, vi } from "vitest";
import type { VueWrapper } from "@vue/test-utils";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import AdminError from "~/components/admin/AdminError.vue";
import ErrorPage from "~/error.vue";

const { requestUrl } = vi.hoisted(() => ({ requestUrl: vi.fn() }));
mockNuxtImport("useRequestURL", () => requestUrl);

let wrapper: VueWrapper;
afterEach(() => wrapper.unmount());

describe("AdminError", () => {
  it.each([
    [404, "Page not found"],
    [500, "This page did not load"],
    [503, "This page did not load"],
  ])("says what happened for a %i, inside the admin shell", async (statusCode, heading) => {
    wrapper = await mountSuspended(AdminError, { props: { statusCode }, route: "/admin/nope" });
    expect(wrapper.find("header.admin-bar").exists()).toBe(true);
    expect(wrapper.find("main h1").text()).toBe(heading);
  });

  it("offers a way back into the admin", async () => {
    wrapper = await mountSuspended(AdminError, { props: { statusCode: 404 }, route: "/admin/nope" });
    const link = wrapper.find("main a");
    expect(link.text()).toBe("Go to the content list");
    expect(link.attributes("href")).toBe("/admin");
  });
});

describe("error.vue", () => {
  const error = { statusCode: 500, message: "D1_ERROR: no such table: site", url: "/admin/nope" };

  it("renders the admin's view on an admin path, without the error's own message", async () => {
    requestUrl.mockReturnValue(new URL("https://digitalseraph.com/Admin/nope"));
    wrapper = await mountSuspended(ErrorPage, { props: { error } });
    // Both views load on demand.
    await vi.waitFor(() => expect(wrapper.find("header.admin-bar").exists()).toBe(true));
    expect(wrapper.text()).not.toContain("D1_ERROR");
  });

  it("renders the theme's view everywhere else", async () => {
    requestUrl.mockReturnValue(new URL("https://digitalseraph.com/administrator"));
    wrapper = await mountSuspended(ErrorPage, { props: { error } });
    await vi.waitFor(() => expect(wrapper.text()).toContain("something broke"));
    expect(wrapper.find("header.admin-bar").exists()).toBe(false);
  });
});
