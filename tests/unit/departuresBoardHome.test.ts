// @vitest-environment nuxt
import { describe, it, expect, beforeEach, vi } from "vitest";
import { computed, ref } from "vue";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import HomeView from "~/themes/departures-board/views/HomeView.vue";
import DbRow from "~/themes/departures-board/components/DbRow.vue";

const mocks = vi.hoisted(() => ({
  posts: [] as unknown[],
  board: { name: "DAVID MILLER", title: "SENIOR SOFTWARE ENGINEER", status: "NEXT STOP: STAFF ROLE" },
  resume: {
    value: {
      header: { name: "David Miller", email: "hello@example.com" },
      contact: { github: "octo", linkedin: "octo-in" },
      skills: [
        { group: "Languages", items: ["PHP", "TypeScript"] },
        { group: "Testing", items: ["Vitest", "Playwright"] },
      ],
    },
  },
}));

mockNuxtImport("useResume", () => () => mocks.resume);
mockNuxtImport("useAsyncData", () => async () => ({ data: ref({ summary: "Lead copy from about." }) }));
vi.mock("~/composables/useBoard", () => ({ useBoard: async () => computed(() => mocks.board) }));
vi.mock("~/composables/useHomeContent", () => ({
  useFeaturedWork: async () =>
    computed(() => [{ id: "w1", stem: "work/01-jump", title: "Jump", year: 2021, role: "Lead Engineer" }]),
  useRecentPosts: async () => computed(() => mocks.posts),
}));

const POST = { id: "p1", stem: "writing/first-post", title: "First post", date: "2026-03-12" };

describe("departures board home", () => {
  beforeEach(() => {
    clearNuxtState("entrance-played");
    mocks.posts = [POST];
    mocks.board = { name: "DAVID MILLER", title: "SENIOR SOFTWARE ENGINEER", status: "NEXT STOP: STAFF ROLE" };
  });

  it("gives the h1 the accessible text of board.name", async () => {
    const wrapper = await mountSuspended(HomeView);
    const h1 = wrapper.get("h1");
    expect(h1.get(".sr-only").text()).toBe("DAVID MILLER");
    expect(h1.get('[aria-hidden="true"]').exists()).toBe(true);
  });

  it("renders the status row from the site board, so site settings edits show", async () => {
    const first = await mountSuspended(HomeView);
    expect(first.get(".db-board__row--status .sr-only").text()).toBe("NEXT STOP: STAFF ROLE");
    first.unmount();
    mocks.board = { ...mocks.board, status: "NOW BOARDING" };
    const second = await mountSuspended(HomeView);
    expect(second.get(".db-board__row--status .sr-only").text()).toBe("NOW BOARDING");
  });

  it("enters the hero on the first mount only", async () => {
    const first = await mountSuspended(HomeView);
    expect(first.get(".db-hero").attributes("data-enter")).toBeDefined();
    expect(first.get(".db-hero .db-board").attributes("data-enter")).toBeDefined();
    first.unmount();
    const second = await mountSuspended(HomeView);
    expect(second.find("[data-enter]").exists()).toBe(false);
  });

  it("enters only the hero on load, never the stack board", async () => {
    const wrapper = await mountSuspended(HomeView);
    expect(wrapper.get("#stack .db-board").attributes("data-enter")).toBeUndefined();
  });

  it("links the hero buttons to the résumé and the email, with the about summary as lead", async () => {
    const wrapper = await mountSuspended(HomeView);
    expect(wrapper.get('a[href="/resume"]').text()).toBe("View résumé");
    expect(wrapper.get('.db-hero a[href="mailto:hello@example.com"]').text()).toBe("Email me");
    expect(wrapper.get(".db-hero__lead").text()).toBe("Lead copy from about.");
  });

  it("lists featured work as timetable rows with hidden column labels", async () => {
    const wrapper = await mountSuspended(HomeView);
    const work = wrapper.get("#work");
    expect(work.get("h2").text()).toBe("Departures");
    const row = work.get('a[href="/work/01-jump"]');
    expect(row.get("h3").text()).toBe("Jump");
    expect(row.classes()).toContain("db-row--2");
    const cols = work.get(".db-cols");
    expect(cols.attributes("aria-hidden")).toBe("true");
    expect(cols.findAll("span").map((s) => s.text())).toEqual(["Year", "Project", "Role"]);
    expect(work.get('a[href="/work"]').text()).toBe("All work");
    expect(wrapper.findAll("ul").every((ul) => ul.attributes("role") === "list")).toBe(true);
  });

  it("names the radio group 'Skill group' with one option per group, the first selected", async () => {
    const wrapper = await mountSuspended(HomeView);
    const fieldset = wrapper.get("#stack fieldset");
    expect(fieldset.get("legend").text()).toBe("Skill group");
    const radios = fieldset.findAll('input[type="radio"]');
    expect(radios).toHaveLength(2);
    expect((radios[0]!.element as HTMLInputElement).checked).toBe(true);
    const region = wrapper.get('#stack [role="region"]');
    const heading = wrapper.get(`#${region.attributes("aria-labelledby")}`);
    expect(heading.text()).toBe("Languages");
    expect(region.findAll(".db-board__row .sr-only").map((s) => s.text())).toEqual(["PHP", "TypeScript"]);
  });

  it("picking the second group shows its items and flips that board in", async () => {
    const wrapper = await mountSuspended(HomeView);
    await wrapper.findAll('#stack input[type="radio"]')[1]!.setValue(true);
    const region = wrapper.get('#stack [role="region"]');
    expect(wrapper.get(`#${region.attributes("aria-labelledby")}`).text()).toBe("Testing");
    expect(region.get(".db-board__row .sr-only").text()).toBe("Vitest");
    expect(region.get(".db-board").attributes("data-enter")).toBeDefined();
    expect(region.findAll(".db-board__row").every((r) => r.classes("db-board__row--status"))).toBe(true);
  });

  it("lists recent posts with a Date cell", async () => {
    const wrapper = await mountSuspended(HomeView);
    const writing = wrapper.get("#writing");
    expect(writing.get("h2").text()).toBe("Writing");
    const row = writing.get('a[href="/writing/first-post"]');
    expect(row.classes()).toContain("db-row--1");
    expect(row.get(".db-row__cell").text()).toBe("Date: Mar 12, 2026");
    expect(writing.get('a[href="/writing"]').text()).toBe("All writing");
  });

  it("omits the writing section when there are no posts", async () => {
    mocks.posts = [];
    const wrapper = await mountSuspended(HomeView);
    expect(wrapper.find("#writing").exists()).toBe(false);
    expect(wrapper.findAll("h2").map((h) => h.text())).toEqual(["Departures", "The stack", "Get in touch"]);
  });

  it("closes with the email as a mailto link and the social links", async () => {
    const wrapper = await mountSuspended(HomeView);
    const close = wrapper.get("#contact");
    expect(close.get('a[href="mailto:hello@example.com"]').text()).toBe("hello@example.com");
    expect(close.find('a[href="https://github.com/octo"]').exists()).toBe(true);
    expect(close.find('a[href="https://linkedin.com/in/octo-in"]').exists()).toBe(true);
  });
});

describe("DbRow", () => {
  const cells = [
    { label: "Year", value: "2021" },
    { label: "Role", value: "Lead Engineer" },
  ];

  it("renders a block link with the title at the given level and a class per cell count", async () => {
    const w = await mountSuspended(DbRow, { props: { to: "/work/x", title: "Jump", cells, headingLevel: "h2" } });
    expect(w.get("a").attributes("href")).toBe("/work/x");
    expect(w.get("a").classes()).toEqual(expect.arrayContaining(["m-row", "db-row", "db-row--2"]));
    expect(w.get("h2.m-row__title").text()).toBe("Jump");
  });

  it("speaks each cell as 'Label: value' through an sr-only prefix", async () => {
    const w = await mountSuspended(DbRow, { props: { to: "/work/x", title: "Jump", cells, headingLevel: "h3" } });
    const rendered = w.findAll(".db-row__cell");
    expect(rendered.map((c) => c.text())).toEqual(["Year: 2021", "Role: Lead Engineer"]);
    expect(rendered.map((c) => c.get(".sr-only").text())).toEqual(["Year:", "Role:"]);
  });
});
