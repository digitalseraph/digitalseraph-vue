// @vitest-environment nuxt
import { afterEach, describe, expect, it } from "vitest";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import type { AdminListItem } from "#shared/types/admin";
import AdminItemList from "~/components/admin/AdminItemList.vue";

const row = (rest: Partial<AdminListItem> = {}): AdminListItem => ({
  slug: "a-post", title: "A post", status: "published", hasDraft: false, date: "2026-01-02", draftUpdatedAt: null, publishedAt: 1, ...rest,
});

let wrapper: Awaited<ReturnType<typeof mountSuspended<typeof AdminItemList>>>;
const open = async (items: AdminListItem[], type: "work" | "writing" = "writing") => {
  wrapper = await mountSuspended(AdminItemList, { props: { type, items } });
};
const rows = () => wrapper.findAll("li");
afterEach(() => wrapper.unmount());

describe("AdminItemList", () => {
  it("lists the items in the order they came, each with a link to its editor", async () => {
    await open([row({ slug: "b", title: "Second letter" }), row({ slug: "a", title: "First letter" })]);
    expect(wrapper.get("ul").attributes("role")).toBe("list");
    expect(rows().map((item) => [item.get("a").text(), item.get("a").attributes("href")])).toEqual([
      ["Second letter", "/admin/writing/b"],
      ["First letter", "/admin/writing/a"],
    ]);
  });

  it.each([
    [{ status: "draft", hasDraft: true }, "Draft"],
    [{ status: "published", hasDraft: false }, "Published"],
    [{ status: "published", hasDraft: true }, "Published, with changes"],
  ] as const)("says the status of %j in words", async (state, text) => {
    await open([row(state)]);
    expect(wrapper.get(".admin-items__status").text()).toBe(text);
  });

  it.each([
    ["2026-01-02", "2026-01-02"],
    ["2021", "2021"],
    ["not a date", "not a date"],
    [null, ""],
  ])("shows the date %j as it is stored", async (date, text) => {
    await open([row({ date })]);
    expect(wrapper.get(".admin-items__date").text()).toBe(text);
  });

  it("takes a title as text, and a link of a strange slug nowhere else", async () => {
    await open([row({ title: "<b>Bold</b>", slug: "../site" })], "work");
    expect(rows()[0]!.get("a").text()).toBe("<b>Bold</b>");
    expect(rows()[0]!.find("b").exists()).toBe(false);
    expect(rows()[0]!.get("a").attributes("href")).toBe("/admin/work/..%2Fsite");
  });

  it("goes by the slug when the title is blank, so that the link has a name", async () => {
    await open([row({ title: "  " })]);
    expect(rows()[0]!.get("a").text()).toBe("a-post");
  });

  it.each([
    ["work", "There are no projects yet."],
    ["writing", "There are no posts yet."],
  ] as const)("says that %s is empty", async (type, sentence) => {
    await open([], type);
    expect(wrapper.text()).toBe(sentence);
    expect(wrapper.find("ul").exists()).toBe(false);
  });
});
