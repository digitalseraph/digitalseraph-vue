// @vitest-environment nuxt
import { describe, it, expect, vi } from "vitest";
import { ref } from "vue";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import WorkIndexView from "~/themes/living-type/views/WorkIndexView.vue";
import WorkDetailView from "~/themes/living-type/views/WorkDetailView.vue";
import { THEME_VIEWS } from "~/themes/registry";
import type { WorkCollectionItem } from "@nuxt/content";

const siblings = ref<Record<string, unknown>>({ prev: null, next: null });
vi.mock("~/composables/useSiblings", () => ({ useProjectSiblings: () => siblings }));

const project = (stem: string, title: string, year: number, extra: Record<string, unknown> = {}) =>
  ({ id: stem, stem, title, year, role: "Lead Engineer", stack: ["Vue 3", "Vite"], summary: "s", ...extra }) as unknown as WorkCollectionItem;

const stubs = { ContentRenderer: { template: "<p class='body'>Body</p>" } };

describe("living type work index", () => {
  const projects = [project("work/02-b", "Bravo", 2023), project("work/01-a", "Alpha", 2021)];

  it("renders an h1 'Work' and one row per project in the given order", async () => {
    const wrapper = await mountSuspended(WorkIndexView, { props: { projects } });
    expect(wrapper.get("h1").text()).toBe("Work");
    const rows = wrapper.findAll("a.lt-row");
    expect(rows.map((r) => r.get("h2").text())).toEqual(["Bravo", "Alpha"]);
    expect(rows[0]!.attributes("href")).toBe("/work/02-b");
    expect(rows[0]!.findAll(".lt-row__cell").map((c) => c.text())).toEqual(["2023", "Lead Engineer"]);
  });

  it("uses a rows list, not a card grid", async () => {
    const wrapper = await mountSuspended(WorkIndexView, { props: { projects } });
    expect(wrapper.find("ul.lt-rows[role='list']").exists()).toBe(true);
    expect(wrapper.find(".grid").exists()).toBe(false);
  });
});

describe("living type work detail", () => {
  const p = project("work/01-jump", "Jump", 2021, { links: { live: "https://x.test", repo: "https://r.test" } });

  it("shows the title, Year/Role/Stack facts and only the links present", async () => {
    siblings.value = { prev: null, next: null };
    const wrapper = await mountSuspended(WorkDetailView, { props: { project: p }, global: { stubs } });
    expect(wrapper.get("h1").text()).toBe("Jump");
    expect(wrapper.findAll("dt").map((d) => d.text())).toEqual(["Year", "Role", "Stack"]);
    expect(wrapper.findAll("dd").map((d) => d.text())).toEqual(["2021", "Lead Engineer", "Vue 3, Vite"]);
    expect(wrapper.findAll(".lt-article__links a").map((a) => a.text())).toEqual(["Live site", "Source"]);
  });

  it("renders prev/next rows with the sibling titles, omitting a null side", async () => {
    siblings.value = { prev: { slug: "00-old", title: "Old one" }, next: null };
    const wrapper = await mountSuspended(WorkDetailView, { props: { project: p }, global: { stubs } });
    const rows = wrapper.findAll("a.lt-row");
    expect(rows).toHaveLength(1);
    expect(rows[0]!.attributes("href")).toBe("/work/00-old");
    expect(rows[0]!.text()).toContain("Old one");
    expect(rows[0]!.text()).toContain("Previous project");
  });
});

describe("living type registry", () => {
  it("registers the work views", () => {
    expect(THEME_VIEWS["living-type"].workIndex).toBeTypeOf("function");
    expect(THEME_VIEWS["living-type"].workDetail).toBeTypeOf("function");
  });
});
