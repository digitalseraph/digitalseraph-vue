// @vitest-environment nuxt
import { describe, it, expect, beforeEach, vi } from "vitest";
import { computed, ref } from "vue";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import HomeView from "~/themes/living-type/views/HomeView.vue";

const mocks = vi.hoisted(() => ({
  posts: [] as unknown[],
  resume: {
    value: {
      header: { name: "David Miller", email: "hello@example.com" },
      contact: { github: "octo", linkedin: "octo-in" },
      skills: [
        { group: "Languages", items: ["PHP", "TypeScript"] },
        { group: "Testing", items: ["Vitest"] },
      ],
    },
  },
}));

mockNuxtImport("useResume", () => () => mocks.resume);
mockNuxtImport("useAsyncData", () => async () => ({ data: ref({ summary: "Lead copy from about." }) }));
vi.mock("~/composables/useHomeContent", () => ({
  useFeaturedWork: async () =>
    computed(() => [{ id: "w1", stem: "work/01-jump", title: "Jump", year: 2021, role: "Lead Engineer" }]),
  useRecentPosts: async () => computed(() => mocks.posts),
}));

const POST = { id: "p1", stem: "writing/first-post", title: "First post", date: "2026-03-12" };

describe("living type home", () => {
  beforeEach(() => {
    clearNuxtState("entrance-played");
    mocks.posts = [POST];
  });

  it("gives the h1 the accessible text 'David Miller' and hides the letters", async () => {
    const wrapper = await mountSuspended(HomeView);
    const h1 = wrapper.get("h1");
    const visible = Array.from(h1.element.childNodes).filter(
      (n) => !(n instanceof Element && n.getAttribute("aria-hidden") === "true"),
    );
    expect(visible.map((n) => n.textContent).join("").trim()).toBe("David Miller");
    expect(h1.find('[aria-hidden="true"]').findAll(".m-letter")).toHaveLength(11);
  });

  it("enters on the first mount only", async () => {
    const first = await mountSuspended(HomeView);
    expect(first.find("[data-enter]").exists()).toBe(true);
    first.unmount();
    const second = await mountSuspended(HomeView);
    expect(second.find("[data-enter]").exists()).toBe(false);
  });

  it("links the hero buttons to the résumé and the email", async () => {
    const wrapper = await mountSuspended(HomeView);
    expect(wrapper.get('a[href="/resume"]').text()).toBe("View résumé");
    expect(wrapper.get('a[href="mailto:hello@example.com"]').text()).toBe("Email me");
    expect(wrapper.text()).toContain("Lead copy from about.");
  });

  it("renders the work and writing rows with their meta cells", async () => {
    const wrapper = await mountSuspended(HomeView);
    const work = wrapper.get('a[href="/work/01-jump"]');
    expect(work.get("h3").text()).toBe("Jump");
    expect(work.findAll(".lt-row__cell").map((c) => c.text())).toEqual(["2021", "Lead Engineer"]);
    expect((work.element as HTMLElement).style.getPropertyValue("--lt-row-cells")).toBe("2");
    const post = wrapper.get('a[href="/writing/first-post"]');
    expect(post.findAll(".lt-row__cell").map((c) => c.text())).toEqual(["Mar 12, 2026"]);
    expect((post.element as HTMLElement).style.getPropertyValue("--lt-row-cells")).toBe("1");
    // list-style: none drops list semantics in Safari, so the lists say they are lists.
    expect(wrapper.findAll("ul").every((ul) => ul.attributes("role") === "list")).toBe(true);
  });

  it("omits the Writing section when there are no posts", async () => {
    mocks.posts = [];
    const wrapper = await mountSuspended(HomeView);
    const headings = wrapper.findAll("h2").map((h) => h.text());
    expect(headings).toEqual(["Selected work", "The stack", "Get in touch"]);
  });

  it("names the weight slider 'Type weight' and sets the section's weight", async () => {
    const wrapper = await mountSuspended(HomeView);
    const input = wrapper.get('input[type="range"]');
    const label = wrapper.get(`label[for="${input.attributes("id")}"]`);
    expect(label.text()).toBe("Type weight");
    expect(input.attributes()).toMatchObject({ min: "200", max: "800", step: "1" });
    await input.setValue("300");
    const section = wrapper.get("#stack");
    expect((section.element as HTMLElement).style.getPropertyValue("--lt-specimen-wght")).toBe("300");
    expect(section.get("output").text()).toBe("300");
  });

  it("sets each skill group as an h3 with its items", async () => {
    const wrapper = await mountSuspended(HomeView);
    const section = wrapper.get("#stack");
    expect(section.findAll("h3").map((h) => h.text())).toEqual(["Languages", "Testing"]);
    expect(section.findAll("li").map((li) => li.text())).toEqual(["PHP", "TypeScript", "Vitest"]);
  });

  it("closes with the email set large and the social links", async () => {
    const wrapper = await mountSuspended(HomeView);
    const close = wrapper.get("#contact");
    expect(close.get('a[href="mailto:hello@example.com"]').text()).toBe("hello@example.com");
    expect(close.find('a[href="https://github.com/octo"]').exists()).toBe(true);
    expect(close.find('a[href="https://linkedin.com/in/octo-in"]').exists()).toBe(true);
  });
});
