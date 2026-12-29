// @vitest-environment nuxt
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Window } from "happy-dom";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import type { AdminListItem } from "#shared/types/admin";
import { useCacheWarning } from "~/composables/useCacheWarning";
import IndexPage from "~/pages/admin/index.vue";
import { SECRET, fakeAdminServer } from "../unit/fakeAdminServer";

let server: ReturnType<typeof fakeAdminServer>;
vi.mock("~/composables/useAdminApi", async (original) => ({
  ...(await original<typeof import("~/composables/useAdminApi")>()),
  useAdminApi: () => server.api,
}));

const item = (slug: string, title: string): AdminListItem => ({
  slug, title, status: "published", hasDraft: false, date: "2026-01-02", draftUpdatedAt: null, publishedAt: 1,
});
const LISTS = { work: [item("jump", "Jump")], writing: [item("two", "Two"), item("one", "One")] };

let wrapper: Awaited<ReturnType<typeof mountSuspended<typeof IndexPage>>>;
async function open() {
  wrapper = await mountSuspended(IndexPage, { attachTo: document.body, route: "/admin" });
  await flushPromises();
}
const main = () => wrapper.get("main");
const section = (name: string) => {
  const heading = wrapper.findAll("h2").find((h) => h.text() === name)!;
  return wrapper.get(`section[aria-labelledby="${heading.attributes("id")}"]`);
};
const titles = (name: string) => section(name).findAll("li a").map((link) => link.text());
const button = (name: string) => wrapper.findAll("button").find((b) => b.text() === name);
const alerts = () => wrapper.findAll('[role="alert"]').map((alert) => alert.text());

beforeEach(() => {
  vi.stubGlobal("localStorage", new Window().localStorage);
  server = fakeAdminServer();
  server.listsAre(LISTS);
});
afterEach(() => {
  wrapper.unmount();
  clearNuxtState();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("/admin", () => {
  it("has both lists from one call, and the pages", async () => {
    await open();
    expect(server.order()).toEqual(["lists"]);
    expect(titles("Work")).toEqual(["Jump"]);
    expect(titles("Writing")).toEqual(["Two", "One"]);
    expect(section("Pages").findAll("a").map((link) => [link.text(), link.attributes("href")])).toEqual([
      ["About", "/admin/about"],
      ["Resume", "/admin/resume"],
      ["Site settings", "/admin/site"],
    ]);
    expect(wrapper.get("h2#work").text()).toBe("Work");
    expect(wrapper.get("h2#writing").text()).toBe("Writing");
    expect(button("New project")).toBeDefined();
    expect(button("New post")).toBeDefined();
  });

  it("says that the lists load, with the pages and the buttons there already", async () => {
    const arrive = server.hold("lists");
    await open();
    expect(main().get('[role="status"]').text()).toBe("Loading the lists");
    expect(main().text()).not.toMatch(/There are no/);
    expect(section("Pages").findAll("a")).toHaveLength(3);
    expect(button("New post")).toBeDefined();
    arrive();
    await flushPromises();
    expect(main().get('[role="status"]').text()).toBe("");
    expect(titles("Work")).toEqual(["Jump"]);
  });

  it("says when they did not load, and tries again without losing the focus", async () => {
    server.next("lists", "offline", 500);
    await open();
    const sentence = "The lists did not load. Check the connection, then try again.";
    expect(alerts()).toEqual([sentence]);
    expect(main().get('[role="status"]').text()).toBe("");
    expect(wrapper.html()).not.toContain(SECRET);
    expect(section("Pages").findAll("a")).toHaveLength(3);
    const again = async () => {
      button("Try again")!.element.focus();
      await button("Try again")!.trigger("click");
      await flushPromises();
    };
    await again();
    expect(alerts()).toEqual([sentence]);
    await again();
    expect(alerts()).toEqual([]);
    expect(titles("Work")).toEqual(["Jump"]);
    expect(document.activeElement).toBe(wrapper.get("h1").element);
  });

  it("says that a list is empty", async () => {
    server.listsAre({ ...LISTS, work: [] });
    await open();
    expect(section("Work").text()).toContain("There are no projects yet.");
    expect(titles("Writing")).toHaveLength(2);
  });

  it("loads the lists each time it is opened", async () => {
    await open();
    wrapper.unmount();
    server.listsAre({ ...LISTS, work: [] });
    await open();
    expect(server.order()).toEqual(["lists", "lists"]);
    expect(titles("Work")).toEqual([]);
  });

  it("loads them again when a dialog closes, and shows the old ones until then", async () => {
    await open();
    await button("New post")!.trigger("click");
    server.listsAre({ ...LISTS, writing: [item("three", "Three")] });
    const arrive = server.hold("lists");
    wrapper.get("dialog").element.dispatchEvent(new Event("close"));
    await flushPromises();
    expect(titles("Writing")).toEqual(["Two", "One"]);
    arrive();
    await flushPromises();
    expect(titles("Writing")).toEqual(["Three"]);
  });

  it("keeps the newest lists when an older answer comes last", async () => {
    const arriveFirst = server.hold("lists");
    server.next("lists", "offline");
    await open();
    await button("New post")!.trigger("click");
    wrapper.get("dialog").element.dispatchEvent(new Event("close"));
    await flushPromises();
    expect(titles("Work")).toEqual(["Jump"]);
    arriveFirst();
    await flushPromises();
    expect(titles("Work")).toEqual(["Jump"]);
    expect(alerts()).toEqual([]);
  });

  it("shows the cache warning after a delete, and clears the cache", async () => {
    useCacheWarning(server.api).report("Deleted", "failed");
    await open();
    expect(main().text()).toContain(
      "Deleted, but the cache was not cleared: visitors may see the old page until the next purge (see the admin runbook).",
    );
    await button("Clear the cache again")!.trigger("click");
    await flushPromises();
    expect(main().text()).toContain("The cache is cleared.");
    // Said once: the next page has nothing left to say.
    wrapper.unmount();
    await open();
    expect(main().text()).not.toContain("cache is cleared");
  });

  describe("the button that clears the cache", () => {
    const cacheButtons = () => wrapper.findAll("button").filter((b) => b.text().startsWith("Clear the cache")).map((b) => b.text());
    const result = () => section("Cache").get('[role="status"]').text();
    async function clear() {
      await button("Clear the cache")!.trigger("click");
      await flushPromises();
    }

    it("is always there, with when to use it, and shows how it went as text", async () => {
      await open();
      expect(section("Cache").text()).toMatch(/when visitors still see an old page/);
      expect(result()).toBe("");
      const arrive = server.hold("purge");
      server.next("purge", "offline");
      await clear();
      expect(result()).toBe("Clearing the cache");
      expect(button("Clear the cache")!.attributes("aria-disabled")).toBe("true");
      arrive();
      await flushPromises();
      expect(result()).toBe("The cache was not cleared. Try again later, or see the admin runbook.");
      expect(wrapper.html()).not.toContain(SECRET);
      await clear();
      expect(result()).toBe("The cache is cleared. Visitors see the current pages.");
      expect(server.order()).toEqual(["lists", "purge", "purge"]);
      // Nothing was published or deleted here, so there is no warning.
      expect(main().text()).not.toMatch(/visitors may see/);
      wrapper.unmount();
      await open();
      expect(result()).toBe("");
    });

    it("makes way for the button of the warning", async () => {
      useCacheWarning(server.api).report("Deleted", "failed");
      await open();
      expect(cacheButtons()).toEqual(["Clear the cache again"]);
      server.next("purge", "offline");
      await button("Clear the cache again")!.trigger("click");
      expect(cacheButtons()).toEqual(["Clear the cache again"]);
      await flushPromises();
      expect(cacheButtons()).toEqual(["Clear the cache again"]);
      await button("Clear the cache again")!.trigger("click");
      await flushPromises();
      expect(cacheButtons()).toEqual(["Clear the cache"]);
      expect(main().text().match(/The cache is cleared\./g)).toHaveLength(1);
    });
  });
});
