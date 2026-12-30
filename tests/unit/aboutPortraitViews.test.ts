// @vitest-environment nuxt
import { describe, it, expect } from "vitest";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import DefaultAbout from "~/themes/default/views/AboutView.vue";
import LivingTypeAbout from "~/themes/living-type/views/AboutView.vue";
import DeparturesBoardAbout from "~/themes/departures-board/views/AboutView.vue";

const VIEWS = [
  ["default", DefaultAbout],
  ["living-type", LivingTypeAbout],
  ["departures-board", DeparturesBoardAbout],
] as const;

const portrait = { src: "/images/portrait.webp", alt: "David Miller" };
const body = { type: "minimark", value: [] };
const stubs = { ContentBody: { template: "<p class='body'>Body</p>" } };

function mount(view: (typeof VIEWS)[number][1], withPortrait: boolean) {
  const about = { title: "About", body, ...(withPortrait ? { portrait } : {}) };
  return mountSuspended(view, { props: { about }, global: { stubs } });
}

describe.each(VIEWS)("%s about portrait", (_theme, view) => {
  it("renders the portrait with fixed dimensions", async () => {
    const img = (await mount(view, true)).get("img.about-portrait");
    expect(img.attributes()).toMatchObject({
      src: "/images/portrait.webp",
      alt: "David Miller",
      width: "800",
      height: "1000",
      decoding: "async",
    });
  });

  it("renders no frame without a portrait", async () => {
    expect((await mount(view, false)).find(".about-portrait-frame").exists()).toBe(false);
  });

  // A cleared portrait field can reach the view, so it must render no frame.
  it("renders no frame when the portrait src is empty", async () => {
    const about = { title: "About", body, portrait: { src: "", alt: "David Miller" } };
    const wrapper = await mountSuspended(view, { props: { about }, global: { stubs } });
    expect(wrapper.find(".about-portrait-frame").exists()).toBe(false);
  });

  it("adds no caption", async () => {
    const frame = (await mount(view, true)).get(".about-portrait-frame");
    expect(frame.find("figcaption").exists()).toBe(false);
    expect(frame.text().trim()).toBe("");
  });
});

describe("departures board portrait slats", () => {
  it("has six aria-hidden slats", async () => {
    const slats = (await mount(DeparturesBoardAbout, true)).findAll(".db-portrait__slat");
    expect(slats).toHaveLength(6);
    for (const slat of slats) expect(slat.attributes("aria-hidden")).toBe("true");
  });
});

describe("default portrait label", () => {
  it("labels the frame like the sidebar cards", async () => {
    const wrapper = await mount(DefaultAbout, true);
    const label = wrapper.get(".about-portrait-frame").element.previousElementSibling;
    expect(label?.textContent?.trim()).toBe("$ cat portrait.webp");
  });
});

describe.each(VIEWS)("%s about heading", (_theme, view) => {
  it("is the title from the admin", async () => {
    const wrapper = await mountSuspended(view, { props: { about: { title: "Hello there", body } }, global: { stubs } });
    // The board splits its text into tiles; its spoken text is whole.
    expect(wrapper.get("h1").html().replace(/<[^>]*>|\s/g, "").toLowerCase()).toContain("hellothere");
  });
});
