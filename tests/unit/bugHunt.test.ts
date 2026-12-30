// @vitest-environment nuxt
import { mountSuspended } from "@nuxt/test-utils/runtime";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref } from "vue";
import BhIssues from "~/themes/bug-hunt/components/BhIssues.vue";
import { createWalker, homeBreakages, walk, type Walker } from "~/themes/bug-hunt/engine/bugs";
import { useBugs, type Bugs } from "~/themes/bug-hunt/useBugs";

const FIELD = { width: 800, height: 500 };
const half = () => 0.5;
const PROJECTS = ["Jump", "Thrivee", "GoFan", "TRPZ", "Editorial"];

describe("a bug", () => {
  it("stays in the field, wherever it starts and heads", () => {
    for (let i = 0; i < 12; i++) {
      let bug: Walker = { ...createWalker(i, FIELD, Math.random), heading: i, pace: 80 };
      for (let step = 0; step < 1500; step++) bug = walk(bug, FIELD, null, 1 / 60, Math.random);
      expect(bug.x).toBeGreaterThanOrEqual(0);
      expect(bug.x).toBeLessThanOrEqual(FIELD.width);
      expect(bug.y).toBeGreaterThanOrEqual(0);
      expect(bug.y).toBeLessThanOrEqual(FIELD.height);
    }
  });

  it("runs from the pointer", () => {
    let bug: Walker = { ...createWalker(0, FIELD, half), x: 400, y: 250, heading: 0, pace: 60 };
    const pointer = { x: 440, y: 250 };
    for (let step = 0; step < 90; step++) bug = walk(bug, FIELD, pointer, 1 / 60, half);
    expect(Math.hypot(bug.x - pointer.x, bug.y - pointer.y)).toBeGreaterThan(80);
  });
});

describe("what goes wrong on the home page", () => {
  it("steals the first letter of the last name, and has no id twice", () => {
    const all = homeBreakages("David Miller", PROJECTS);
    expect(all[0]).toEqual({ id: "letter-5", issue: "The M is missing", fix: "put the M back", letter: "M" });
    expect(new Set(all.map((b) => b.id)).size).toBe(all.length);
    expect(all.length).toBeGreaterThanOrEqual(8);
  });

  it("breaks no project that is not there", () => {
    expect(homeBreakages("Ada", []).filter((b) => /flip|drop|blur/.test(b.id))).toEqual([]);
  });
});

describe("the list of issues", () => {
  let bugs: Bugs;
  const Host = defineComponent({
    setup() {
      const field = ref<HTMLElement | null>(null);
      bugs = useBugs(field, () => homeBreakages("David Miller", PROJECTS).slice(0, 2));
      return () => h("div", { ref: field }, [h(BhIssues, { bugs, headingLevel: "h2" })]);
    },
  });
  afterEach(() => vi.restoreAllMocks());

  it("fixes one by one, says so, moves the focus on, and then offers a deploy", async () => {
    const wrapper = await mountSuspended(Host, { attachTo: document.body });
    expect(wrapper.get("h2").text()).toBe("2 open issues");
    expect(bugs.broken.value.has("letter-5")).toBe(true);

    await wrapper.get('button[aria-label="Fix: The M is missing"]').trigger("click");
    expect(bugs.broken.value.has("letter-5")).toBe(false);
    expect(wrapper.get("h2").text()).toBe("1 open issue");
    expect(wrapper.get('[role="status"]').text()).toBe("fix: put the M back. 1 left");
    await vi.waitFor(() => expect(document.activeElement?.getAttribute("aria-label")).toBe("Fix: Thrivee is upside down"));

    await wrapper.get('button[aria-label="Fix: Thrivee is upside down"]').trigger("click");
    expect(wrapper.get("h2").text()).toBe("No known bugs");
    await vi.waitFor(() => expect(document.activeElement?.textContent).toBe("Deploy on a Friday"));
    wrapper.unmount();
  });
});
