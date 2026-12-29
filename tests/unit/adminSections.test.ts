import { describe, expect, it } from "vitest";
import { ADMIN_SECTIONS, currentSection } from "~/utils/admin/sections";

describe("admin sections", () => {
  it("are Work, Writing, About, Resume and Site, in that order", () => {
    expect(ADMIN_SECTIONS.map((s) => s.label)).toEqual(["Work", "Writing", "About", "Resume", "Site"]);
  });

  it.each([
    ["/admin", "", "work"],
    ["/admin", "#work", "work"],
    ["/admin", "#writing", "writing"],
    ["/admin", "#admin-main", "work"],
    ["/admin/", "", "work"],
    ["/admin/work/01-jump", "", "work"],
    ["/admin/writing/2026-01-01-hello", "", "writing"],
    ["/Admin/Writing/2026-01-01-hello", "#top", "writing"],
    ["/admin/about", "", "about"],
    ["/admin/resume", "", "resume"],
    ["/admin/site", "", "site"],
    ["/admin/sitemap", "", null],
    ["/work", "", null],
  ])("%s%s is in %s", (path, hash, id) => {
    expect(currentSection(path, hash)).toBe(id);
  });
});
