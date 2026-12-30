// @vitest-environment nuxt
import { flushPromises } from "@vue/test-utils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ref } from "vue";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import ResumeTerminal from "~/components/resume/ResumeTerminal.vue";
import ResumePrompt from "~/components/resume/ResumePrompt.vue";
import { useMotionStore } from "~/stores/motion";
import { useThemeStore } from "~/stores/theme";

const resume = {
  header: { name: "Ada", title: "Engineer", location: "Here", email: "a@example.com", github: "ada", linkedin: "ada" },
  summary: "Text", experience: [], education: [], certifications: [], skills: [],
  contact: { email: "a@example.com", github: "ada", linkedin: "ada" },
};
mockNuxtImport("useResume", () => () => ref(resume));
mockNuxtImport("useContentIndex", () => () => ({ projects: ref([]), posts: ref([]) }));

let wrapper: Awaited<ReturnType<typeof mountSuspended>>;
type Result = "switched" | "overtaken" | "failed";
let answer!: (result: Result) => void;
let switchTheme: ReturnType<typeof vi.spyOn>;
const log = () => wrapper.get('[role="log"]').text();

beforeEach(async () => {
  switchTheme = vi.spyOn(useThemeStore(), "switchTheme").mockImplementation(
    () => new Promise((resolve) => { answer = resolve as typeof answer; }),
  );
  useMotionStore().reduced = true; // the intro types at once
  wrapper = await mountSuspended(ResumeTerminal);
  await vi.waitFor(() => expect(log()).toContain("Ada"));
});
afterEach(() => {
  wrapper.unmount();
  vi.restoreAllMocks();
});

async function run(command: string) {
  wrapper.findComponent(ResumePrompt).vm.$emit("submit", command);
  await flushPromises();
}

it("says that a theme is loading, without the page's own notice", async () => {
  await run("theme living-type");
  expect(switchTheme).toHaveBeenCalledWith("living-type", { quiet: true });
  expect(log()).toContain("theme: loading living-type...");
});

it.each([
  ["switched", "theme: living-type"],
  ["failed", "theme: could not load living-type"],
  ["overtaken", "theme: living-type skipped, a newer pick took over"],
] as const)("answers a %s theme in the same place", async (result, text) => {
  await run("theme living-type");
  answer(result);
  await flushPromises();
  expect(log()).toContain(text);
  expect(log()).not.toContain("loading");
  expect(log().match(/theme living-type/g)).toHaveLength(1);
});

it("still answers after a clear", async () => {
  await run("theme living-type");
  await run("clear");
  expect(log()).not.toContain("theme");
  answer("failed");
  await flushPromises();
  expect(log()).toContain("theme: could not load living-type");
});

it("leaves a failure to the page's notice when the visitor has gone to another page", async () => {
  await run("theme living-type");
  wrapper.unmount();
  answer("failed");
  await flushPromises();
  expect(useThemeStore().notice).toEqual({ theme: "living-type", state: "failed" });
  useThemeStore().dismissNotice();
});

it("knows only the themes that the site offers", async () => {
  useThemeStore().offered = ["default", "reading"];
  await run("theme list");
  expect(log()).toContain("themes: default, reading");
  await run("theme query");
  expect(log()).toContain("unknown theme 'query'");
});
