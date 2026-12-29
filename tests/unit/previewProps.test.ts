import { describe, expect, it } from "vitest";
import type { MinimarkBody } from "#shared/types/content";
import { previewProps, validData } from "~/utils/admin/previewProps";

const body: MinimarkBody = { type: "minimark", value: [["p", {}, "Hi"]] };
const post = { title: "A post", date: "2026-01-02", excerpt: "About it." };
const project = { title: "A project", year: 2026, role: "Lead", stack: ["Vue"], summary: "About it." };
const about = { title: "About", summary: "Me." };

describe("previewProps", () => {
  it("builds post props with stem writing/<slug>", () => {
    const data = { ...post, tags: ["a"] };
    expect(previewProps({ type: "writing", slug: "x" }, data, body, null)).toEqual({
      view: "post",
      props: { post: { ...data, id: "writing/x", stem: "writing/x", body } },
    });
  });

  it("builds workDetail props with stem work/<slug>", () => {
    expect(previewProps({ type: "work", slug: "x" }, { ...project, featured: true }, body, null)).toEqual({
      view: "workDetail",
      props: { project: { ...project, featured: true, id: "work/x", stem: "work/x", body } },
    });
  });

  it("builds about props", () => {
    expect(previewProps({ type: "about" }, about, body, null)).toEqual({ view: "about", props: { about: { ...about, body } } });
  });

  it("fills in the schema's defaults", () => {
    expect(previewProps({ type: "writing", slug: "x" }, post, body, null)?.props.post).toMatchObject({ tags: [] });
  });

  it("falls back to the last valid data when the draft is invalid", () => {
    const lastValid = { ...post, tags: [] };
    const result = previewProps({ type: "writing", slug: "x" }, { ...post, title: "" }, body, lastValid);
    expect(result?.props.post).toMatchObject({ title: "A post", stem: "writing/x", body });
  });

  it("prefers valid data over the last valid data", () => {
    const result = previewProps({ type: "about" }, about, body, { title: "Old", summary: "Old." });
    expect(result?.props.about).toMatchObject({ title: "About" });
  });

  it("returns null with no valid data", () => {
    expect(previewProps({ type: "writing", slug: "x" }, { title: "Only a title" }, body, null)).toBeNull();
  });

  it("returns null for a type with no page of its own", () => {
    expect(previewProps({ type: "site" }, {}, body, {})).toBeNull();
    expect(previewProps({ type: "resume" }, {}, body, {})).toBeNull();
  });
});

describe("validData", () => {
  it("is the parsed data, or null", () => {
    expect(validData("writing", post)).toEqual({ ...post, tags: [] });
    expect(validData("writing", {})).toBeNull();
    expect(validData("site", { theme: "default" })).toBeNull();
  });
});
