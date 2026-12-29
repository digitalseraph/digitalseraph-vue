// @vitest-environment nuxt
import { describe, it, expect, beforeEach, vi } from "vitest";
import { h, nextTick } from "vue";
import { mockNuxtImport, mountSuspended } from "@nuxt/test-utils/runtime";
import { useThemeStore } from "~/stores/theme";
import LayoutView from "~/themes/departures-board/views/LayoutView.vue";

const mocks = vi.hoisted(() => ({
  resume: { value: { contact: { github: "octo", linkedin: "octo-in" } } },
}));
mockNuxtImport("useResume", () => () => mocks.resume);

async function mountAt(route: string) {
  return mountSuspended(LayoutView, { route, slots: { default: () => h("p", "Page body") } });
}

describe("departures board layout", () => {
  beforeEach(() => {
    useThemeStore().activate("departures-board");
  });

  it("puts the skip link first, pointing at #main", async () => {
    const wrapper = await mountAt("/");
    const first = wrapper.findAll("a")[0]!;
    expect(first.text()).toBe("Skip to content");
    expect(first.attributes("href")).toBe("#main");
    expect(wrapper.find("main#main").text()).toContain("Page body");
  });

  it("lists five primary links with the wordmark home", async () => {
    const wrapper = await mountAt("/");
    const nav = wrapper.find('nav[aria-label="Primary"]');
    expect(nav.findAll("a").map((a) => a.text())).toEqual(["Work", "Writing", "Résumé", "About", "Contact"]);
    expect(wrapper.find("header a[href='/']").text()).toBe("David Miller");
  });

  it("marks only the matching route as the current page", async () => {
    const wrapper = await mountAt("/work/01-jump");
    const current = wrapper.findAll('nav[aria-label="Primary"] a[aria-current="page"]');
    expect(current.map((a) => a.text())).toEqual(["Work"]);
  });

  it("has no terminal chrome or command palette", async () => {
    const wrapper = await mountAt("/");
    const texts = Array.from(wrapper.element.parentElement!.querySelectorAll("*"))
      .flatMap((el) => Array.from(el.childNodes))
      .filter((n) => n.nodeType === Node.TEXT_NODE)
      .map((n) => n.textContent!.trim())
      .filter(Boolean);
    expect(texts.filter((t) => t.startsWith("$") || t.startsWith("~/"))).toEqual([]);
    // The palette's key binding is default-only: pressing it must open no dialog.
    for (const key of [{ ctrlKey: true }, { metaKey: true }]) {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ...key, bubbles: true }));
    }
    await nextTick();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("exposes a mode toggle that flips the store and its label", async () => {
    const store = useThemeStore();
    store.setMode("dark");
    const wrapper = await mountAt("/");
    const toggle = wrapper.find('button[aria-label="Switch to light mode"]');
    expect(toggle.attributes()).not.toHaveProperty("aria-pressed"); // its label already says what it does
    await toggle.trigger("click");
    expect(store.mode).toBe("light");
    expect(wrapper.find('button[aria-label="Switch to dark mode"]').exists()).toBe(true);
    store.setMode("dark");
  });

  it("opens the menu dialog from the Menu button", async () => {
    const wrapper = await mountAt("/");
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
    await wrapper.find('button[aria-haspopup="dialog"]').trigger("click");
    const dialog = wrapper.find('[role="dialog"]');
    expect(dialog.attributes("aria-label")).toBe("Menu");
    expect(dialog.attributes("aria-modal")).toBe("true");
    expect(dialog.findAll("nav a")).toHaveLength(5);
    wrapper.unmount();
  });

  it("shows the year and the resume links in the footer", async () => {
    const wrapper = await mountAt("/");
    const footer = wrapper.find("footer");
    expect(footer.text()).toContain(String(new Date().getFullYear()));
    expect(footer.find('a[href="https://github.com/octo"]').exists()).toBe(true);
    expect(footer.find('a[href="https://linkedin.com/in/octo-in"]').exists()).toBe(true);
  });

  it("closes the menu and releases the scroll lock when the viewport reaches 768px", async () => {
    let onChange: ((e: { matches: boolean }) => void) | undefined;
    const original = window.matchMedia;
    window.matchMedia = vi.fn(() => ({
      matches: false,
      addEventListener: (_: string, cb: typeof onChange) => (onChange = cb),
      removeEventListener: () => (onChange = undefined),
    })) as never;
    try {
      const wrapper = await mountAt("/");
      await wrapper.find('button[aria-haspopup="dialog"]').trigger("click");
      expect(document.documentElement.style.overflow).toBe("hidden");
      onChange!({ matches: true });
      await nextTick();
      expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
      expect(document.documentElement.style.overflow).toBe("");
      expect(onChange).toBeUndefined(); // listener removed on close
      wrapper.unmount();
    } finally {
      window.matchMedia = original;
    }
  });
});
