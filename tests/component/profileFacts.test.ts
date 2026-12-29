// @vitest-environment nuxt
import { beforeEach, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { mockNuxtImport, mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime";
import HeroTerminal from "~/components/landing/HeroTerminal.vue";
import AboutTeaser from "~/components/landing/AboutTeaser.vue";
import AboutView from "~/themes/default/views/AboutView.vue";
import { useMotionStore } from "~/stores/motion";

const { current } = vi.hoisted(() => ({ current: { value: null as unknown } }));
mockNuxtImport("useResume", () => () => ref(current.value));
let summary = "I build things.";
registerEndpoint("/api/content/about", () => ({ summary }));

const header = { name: "Ada", title: "Staff Engineer", location: "Paris (Remote)", email: "a@example.com", github: "ada", linkedin: "ada" };
const employed = { header, experience: [{ role: "Engineer", company: "New Co, Inc.", end: "present" }] };
const between = { header, experience: [{ role: "Engineer", company: "Old Co", end: "2024-01" }] };
const text = (wrapper: { text(): string }) => wrapper.text().replace(/\s+/g, " ");

beforeEach(() => {
  clearNuxtData();
  summary = "I build things.";
  useMotionStore().reduced = true; // the terminal shows its lines at once
});

async function hero() {
  const wrapper = await mountSuspended(HeroTerminal);
  await nextTick();
  await vi.waitFor(() => expect(text(wrapper)).toContain("years"));
  return wrapper;
}

it("the home terminal shows the resume's title and employer", async () => {
  current.value = employed;
  const wrapper = await hero();
  expect(text(wrapper)).toContain("Staff Engineer · New Co · ");
  expect(wrapper.findAll("a").find((a) => a.text() === "New Co")!.attributes("href")).toBe("/resume");
});

it("the home terminal leaves the employer out between jobs", async () => {
  current.value = between;
  const shown = text(await hero());
  expect(shown).toMatch(/Staff Engineer · \d+\+ years/);
  expect(shown).not.toContain("Old Co");
});

it("the home About text is the About summary and the employer", async () => {
  current.value = employed;
  expect(text(await mountSuspended(AboutTeaser))).toContain("I build things. Currently at New Co.");
  current.value = between;
  expect(text(await mountSuspended(AboutTeaser))).not.toContain("Currently at");
});

it("the home About text has no empty paragraph and no stray space", async () => {
  summary = "";
  current.value = employed;
  expect((await mountSuspended(AboutTeaser)).get("p").element.textContent).toBe("Currently at New Co.");
  clearNuxtData();
  current.value = between;
  expect((await mountSuspended(AboutTeaser)).find("p").exists()).toBe(false);
});

/** The sidebar's labels with their answers. */
async function sidebar() {
  const wrapper = await mountSuspended(AboutView, { props: { about: null } });
  return Object.fromEntries(wrapper.findAll("dt").map((dt) => [dt.text(), dt.element.nextElementSibling!.textContent]));
}

it("the About sidebar shows the resume's facts", async () => {
  current.value = employed;
  expect(await sidebar()).toMatchObject({
    currently: "Staff Engineer at New Co", role: "Staff Engineer", company: "New Co", location: "Paris (Remote)",
  });
});

it("the About sidebar has no line without an answer", async () => {
  current.value = between;
  const facts = await sidebar();
  expect(facts).toMatchObject({ role: "Staff Engineer" });
  expect(facts).not.toHaveProperty("company");
  expect(facts).not.toHaveProperty("currently"); // the title of a job that has ended is not "currently"
  current.value = null;
  const bare = await sidebar();
  for (const label of ["currently", "role", "company", "location"]) expect(bare).not.toHaveProperty(label);
});
