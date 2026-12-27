// @vitest-environment nuxt
import { describe, it, expect } from "vitest";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import ResumePrompt from "~/components/resume/ResumePrompt.vue";

describe("ResumePrompt — history navigation", () => {
  it("ArrowUp recalls the most recent history entry", async () => {
    let current = "";
    const wrapper = await mountSuspended(ResumePrompt, {
      props: {
        modelValue: "",
        username: "user00001",
        history: ["whoami", "help", "contact"],
        commands: [],
        projectSlugs: [],
        postSlugs: [],
        "onUpdate:modelValue": (v: string) => { current = v; },
      },
    });
    const input = wrapper.find("input");
    await input.trigger("keydown", { key: "ArrowUp" });
    expect(current).toBe("contact");
  });

  it("ArrowUp twice walks further back into history", async () => {
    let current = "";
    const wrapper = await mountSuspended(ResumePrompt, {
      props: {
        modelValue: "",
        history: ["whoami", "help", "contact"],
        commands: [], projectSlugs: [], postSlugs: [],
        "onUpdate:modelValue": (v: string) => { current = v; },
      },
    });
    const input = wrapper.find("input");
    await input.trigger("keydown", { key: "ArrowUp" });
    await input.trigger("keydown", { key: "ArrowUp" });
    expect(current).toBe("help");
  });

  it("ArrowDown past newest clears the input", async () => {
    let current = "";
    const wrapper = await mountSuspended(ResumePrompt, {
      props: {
        modelValue: "",
        history: ["whoami"],
        commands: [], projectSlugs: [], postSlugs: [],
        "onUpdate:modelValue": (v: string) => { current = v; },
      },
    });
    const input = wrapper.find("input");
    await input.trigger("keydown", { key: "ArrowUp" });
    expect(current).toBe("whoami");
    await input.trigger("keydown", { key: "ArrowDown" });
    expect(current).toBe("");
  });
});

describe("ResumePrompt — Tab completion", () => {
  it("Tab with a single matching command completes the input", async () => {
    let current = "who";
    const wrapper = await mountSuspended(ResumePrompt, {
      props: {
        modelValue: "who",
        history: [],
        commands: ["whoami", "help"],
        projectSlugs: [],
        postSlugs: [],
        "onUpdate:modelValue": (v: string) => { current = v; },
      },
    });
    const input = wrapper.find("input");
    await input.trigger("keydown", { key: "Tab" });
    expect(current).toBe("whoami");
  });

  it("Tab with multiple matches emits candidates and leaves input alone", async () => {
    let current = "c";
    const candidates: string[][] = [];
    const wrapper = await mountSuspended(ResumePrompt, {
      props: {
        modelValue: "c",
        history: [],
        commands: ["cat summary.md", "contact", "clear"],
        projectSlugs: [],
        postSlugs: [],
        "onUpdate:modelValue": (v: string) => { current = v; },
        "onCandidates": (v: string[]) => { candidates.push(v); },
      },
    });
    const input = wrapper.find("input");
    await input.trigger("keydown", { key: "Tab" });
    expect(current).toBe("c");
    expect(candidates.length).toBe(1);
    expect(candidates[0]).toEqual(expect.arrayContaining(["cat summary.md", "contact", "clear"]));
  });
});

describe("ResumePrompt — keyboard release", () => {
  async function mountPrompt(modelValue: string, onUpdate: (v: string) => void = () => {}) {
    return mountSuspended(ResumePrompt, {
      attachTo: document.body,
      props: {
        modelValue,
        history: [],
        commands: ["whoami", "help"],
        projectSlugs: [],
        postSlugs: [],
        "onUpdate:modelValue": onUpdate,
      },
    });
  }

  function press(el: Element, init: KeyboardEventInit) {
    const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    el.dispatchEvent(event);
    return event;
  }

  it("Tab on an empty prompt is not prevented", async () => {
    const wrapper = await mountPrompt("");
    const event = press(wrapper.find("input").element, { key: "Tab" });
    expect(event.defaultPrevented).toBe(false);
    wrapper.unmount();
  });

  it("Shift+Tab is never prevented", async () => {
    const wrapper = await mountPrompt("who");
    const event = press(wrapper.find("input").element, { key: "Tab", shiftKey: true });
    expect(event.defaultPrevented).toBe(false);
    wrapper.unmount();
  });

  it("Tab with text still completes", async () => {
    let current = "who";
    const wrapper = await mountPrompt("who", (v) => { current = v; });
    const event = press(wrapper.find("input").element, { key: "Tab" });
    expect(event.defaultPrevented).toBe(true);
    expect(current).toBe("whoami");
    wrapper.unmount();
  });

  it("Escape blurs the input", async () => {
    const wrapper = await mountPrompt("");
    const input = wrapper.find("input").element as HTMLInputElement;
    input.focus();
    expect(document.activeElement).toBe(input);
    press(input, { key: "Escape" });
    expect(document.activeElement).not.toBe(input);
    wrapper.unmount();
  });
});
