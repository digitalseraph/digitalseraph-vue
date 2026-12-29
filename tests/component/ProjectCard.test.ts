// @vitest-environment nuxt
import { describe, expect, it } from "vitest";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import ProjectCard from "~/components/primitives/ProjectCard.vue";

const tags = (count: number) => Array.from({ length: count }, (_, i) => `Tool ${i + 1}`);
const card = (props: { stack?: string[]; cover?: string } = {}) =>
  mountSuspended(ProjectCard, {
    props: { slug: "01-jump", title: "Jump", year: 2021, role: "Lead Engineer", summary: "A shortener.", stack: tags(3), ...props },
  });

describe("ProjectCard", () => {
  it("names the project once and links to its page", async () => {
    const wrapper = await card({ cover: "/og/jump.svg" });
    expect(wrapper.get("a").attributes("href")).toBe("/work/01-jump");
    expect(wrapper.get("h3").text()).toBe("Jump");
    // The drawing for link previews only repeats the title.
    expect(wrapper.find("img").exists()).toBe(false);
    // A link starts with its project's name when it is read out.
    expect(wrapper.get("a").text()).toMatch(/^Jump/);
    for (const text of ["Lead Engineer", "2021", "A shortener."]) expect(wrapper.text()).toContain(text);
  });

  it("shows a real picture", async () => {
    const image = (await card({ cover: "/media/0123abcd.png" })).get("img");
    expect(image.attributes()).toMatchObject({ src: "/media/0123abcd.png", alt: "", loading: "lazy" });
  });

  it.each([
    [6, 6, null],
    [7, 7, null], // one more tag takes no more room than "+1 more"
    [8, 6, "+2 more"],
    [14, 6, "+8 more"],
  ])("of %i tags it shows %i, and says %s", async (count, shown, rest) => {
    const text = (await card({ stack: tags(count) })).text();
    expect(text.match(/Tool \d+/g)).toHaveLength(shown);
    if (rest) expect(text).toContain(rest);
    else expect(text).not.toContain("more");
  });
});
