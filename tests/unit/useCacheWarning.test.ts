// @vitest-environment nuxt
import { afterEach, describe, expect, it } from "vitest";
import { useCacheWarning } from "~/composables/useCacheWarning";
import { fakeAdminServer } from "./fakeAdminServer";

const open = (server = fakeAdminServer()) => ({ server, cache: useCacheWarning(server.api) });
/** What another page of the admin sees. */
const elsewhere = () => {
  const { state, done } = useCacheWarning(fakeAdminServer().api);
  return [state.value, done.value];
};

afterEach(() => clearNuxtState());

describe("the cache warning", () => {
  it("starts without one", () => {
    expect(open().cache.state.value).toBe("fine");
  });

  it.each(["failed", "not-configured"] as const)("is one for the whole admin after a write whose purge is %s", (purge) => {
    open().cache.report("Published", purge);
    expect(elsewhere()).toEqual(["stale", "Published"]);
  });

  it("names the newest write that did not clear the cache", () => {
    const { cache } = open();
    cache.report("Published", "failed");
    cache.report("Deleted", "failed");
    expect(elsewhere()).toEqual(["stale", "Deleted"]);
  });

  it("goes with a later write that cleared the cache", () => {
    const { cache } = open();
    cache.report("Published", "failed");
    cache.report("Deleted", "ok");
    expect(elsewhere()[0]).toBe("fine");
  });

  it("is not changed by a write that had nothing to clear", () => {
    const { cache } = open();
    cache.report("Deleted", null);
    expect(elsewhere()[0]).toBe("fine");
    cache.report("Published", "failed");
    cache.report("Deleted", null);
    expect(elsewhere()).toEqual(["stale", "Published"]);
  });

  it("is cleared by hand, and says so when that fails", async () => {
    const { server, cache } = open();
    cache.report("Published", "failed");
    server.next("purge", "offline");
    await cache.clear();
    expect(elsewhere()).toEqual(["failed", "Published"]);
    await cache.clear();
    expect(elsewhere()[0]).toBe("cleared");
    cache.dismiss();
    expect(elsewhere()[0]).toBe("fine");
  });

  it("is dismissed only once it is cleared", () => {
    const { cache } = open();
    cache.report("Published", "failed");
    cache.dismiss();
    expect(elsewhere()[0]).toBe("stale");
  });

  it("purges once for two quick clicks, also on two pages", async () => {
    const { server, cache } = open();
    cache.report("Published", "failed");
    await Promise.all([cache.clear(), useCacheWarning(server.api).clear()]);
    expect(server.order()).toEqual(["purge"]);
  });

  it("does not take a purge from before a write for one after it", async () => {
    const { server, cache } = open();
    cache.report("Published", "failed");
    const arrive = server.hold("purge");
    const clearing = cache.clear();
    cache.report("Deleted", "failed");
    arrive();
    await clearing;
    expect(elsewhere()).toEqual(["stale", "Deleted"]);
  });

  it("takes a purge as one for a write that had nothing to clear", async () => {
    const { server, cache } = open();
    cache.report("Published", "failed");
    const arrive = server.hold("purge");
    const clearing = cache.clear();
    cache.report("Deleted", null);
    arrive();
    await clearing;
    expect(elsewhere()[0]).toBe("cleared");
  });
});
