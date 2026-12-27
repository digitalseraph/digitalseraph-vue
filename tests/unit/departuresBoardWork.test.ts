// @vitest-environment nuxt
import { describe, it, expect, vi } from "vitest";
import { ref } from "vue";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import WorkIndexView from "~/themes/departures-board/views/WorkIndexView.vue";
import WorkDetailView from "~/themes/departures-board/views/WorkDetailView.vue";
import DbRow from "~/themes/departures-board/components/DbRow.vue";
import { THEME_VIEWS } from "~/themes/registry";
import type { WorkCollectionItem } from "@nuxt/content";

const siblings = ref<Record<string, unknown>>({ prev: null, next: null });
vi.mock("~/composables/useSiblings", () => ({ useProjectSiblings: () => siblings }));

const project = (stem: string, title: string, year: number, extra: Record<string, unknown> = {}) =>
  ({ id: stem, stem, title, year, role: "Lead Engineer", stack: ["Vue 3", "Vite"], summary: "s", ...extra }) as unknown as WorkCollectionItem;

const stubs = { ContentRenderer: { template: "<p class='body'>Body</p>" } };

describe("departures board row with three cells", () => {
  it("uses the three-cell class and renders every cell with a screen-reader label", async () => {
    const wrapper = await mountSuspended(DbRow, {
      props: {
        to: "/x",
        title: "Thing",
        headingLevel: "h2",
        cells: [
          { label: "Year", value: "2021" },
          { label: "Role", value: "Lead" },
          { label: "Gate", value: "4" },
        ],
      },
    });
    expect(wrapper.classes()).toContain("db-row--3");
    expect(wrapper.findAll(".db-row__cell").map((c) => c.text())).toEqual(["Year: 2021", "Role: Lead", "Gate: 4"]);
  });
});

describe("departures board work index", () => {
  const projects = [project("work/02-b", "Bravo", 2023), project("work/01-a", "Alpha", 2021)];

  it("renders a static board h1 'Work' and one row per project in the given order", async () => {
    const wrapper = await mountSuspended(WorkIndexView, { props: { projects } });
    const h1 = wrapper.get("h1");
    expect(h1.get(".sr-only").text()).toBe("Work");
    expect(h1.get('[aria-hidden="true"]').exists()).toBe(true);
    expect(wrapper.get(".db-board").attributes("data-enter")).toBeUndefined();
    const rows = wrapper.findAll("a.db-row");
    expect(rows.map((r) => r.get("h2").text())).toEqual(["Bravo", "Alpha"]);
    expect(rows[0]!.attributes("href")).toBe("/work/02-b");
    expect(rows[0]!.findAll(".db-row__cell").map((c) => c.text())).toEqual(["Year: 2023", "Role: Lead Engineer"]);
  });

  it("labels the columns Year, Project and Role, hidden from assistive tech", async () => {
    const wrapper = await mountSuspended(WorkIndexView, { props: { projects } });
    const cols = wrapper.get(".db-cols");
    expect(cols.attributes("aria-hidden")).toBe("true");
    expect(cols.findAll("span").map((s) => s.text())).toEqual(["Year", "Project", "Role"]);
  });

  it("uses a rows list, not a card grid", async () => {
    const wrapper = await mountSuspended(WorkIndexView, { props: { projects } });
    expect(wrapper.find("ul.db-rows[role='list']").exists()).toBe(true);
    expect(wrapper.find(".grid").exists()).toBe(false);
  });
});

describe("departures board work detail", () => {
  const p = project("work/01-jump", "Jump", 2021, { links: { live: "https://x.test", repo: "https://r.test" } });
  const mountDetail = (proj: WorkCollectionItem) => mountSuspended(WorkDetailView, { props: { project: proj }, global: { stubs } });

  it("gives the h1 the project title as accessible text", async () => {
    siblings.value = { prev: null, next: null };
    const wrapper = await mountDetail(p);
    expect(wrapper.get("h1 .sr-only").text()).toBe("Jump");
  });

  it("shows Year, Role and Stack facts", async () => {
    const wrapper = await mountDetail(p);
    expect(wrapper.findAll("dt").map((d) => d.text())).toEqual(["Year", "Role", "Stack"]);
    expect(wrapper.findAll("dd").map((d) => d.text())).toEqual(["2021", "Lead Engineer", "Vue 3, Vite"]);
  });

  it("shows only the links present, external ones in a new tab", async () => {
    const wrapper = await mountDetail(p);
    const links = wrapper.findAll(".db-article__links a");
    expect(links.map((a) => a.text())).toEqual(["Live site", "Source"]);
    for (const a of links) {
      expect(a.attributes("target")).toBe("_blank");
      expect(a.attributes("rel")).toContain("noopener");
    }
  });

  it("links an internal write-up path in the same tab", async () => {
    const wrapper = await mountDetail(project("work/01-jump", "Jump", 2021, { links: { writeup: "/writing/jump" } }));
    const a = wrapper.get(".db-article__links a");
    expect(a.text()).toBe("Write-up");
    expect(a.attributes("href")).toBe("/writing/jump");
    expect(a.attributes("target")).toBeUndefined();
  });

  it("links an external write-up in a new tab", async () => {
    const wrapper = await mountDetail(project("work/01-jump", "Jump", 2021, { links: { writeup: "https://w.test/post" } }));
    expect(wrapper.get(".db-article__links a").attributes("target")).toBe("_blank");
  });

  it("treats a protocol-relative write-up as external", async () => {
    const wrapper = await mountDetail(project("work/01-jump", "Jump", 2021, { links: { writeup: "//w.test/post" } }));
    expect(wrapper.get(".db-article__links a").attributes("target")).toBe("_blank");
  });

  it("omits the links list when there are none", async () => {
    const wrapper = await mountDetail(project("work/01-jump", "Jump", 2021));
    expect(wrapper.find(".db-article__links").exists()).toBe(false);
  });

  it("renders prev/next rows with the sibling titles, omitting a null side", async () => {
    siblings.value = { prev: { slug: "00-old", title: "Old one" }, next: null };
    const wrapper = await mountDetail(p);
    const rows = wrapper.findAll("a.db-row");
    expect(rows).toHaveLength(1);
    expect(rows[0]!.attributes("href")).toBe("/work/00-old");
    expect(rows[0]!.text()).toContain("Old one");
    expect(rows[0]!.text()).toContain("Previous project");
  });

  it("renders both sides with their labels", async () => {
    siblings.value = { prev: { slug: "00-old", title: "Old one" }, next: { slug: "02-new", title: "New one" } };
    const wrapper = await mountDetail(p);
    const rows = wrapper.findAll("a.db-row");
    expect(rows.map((r) => r.text())).toEqual([expect.stringContaining("Previous project"), expect.stringContaining("Next project")]);
  });
});

describe("departures board registry", () => {
  it("registers the work views", () => {
    expect(THEME_VIEWS["departures-board"].workIndex).toBeTypeOf("function");
    expect(THEME_VIEWS["departures-board"].workDetail).toBeTypeOf("function");
  });
});
