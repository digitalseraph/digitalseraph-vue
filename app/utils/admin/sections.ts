export type AdminSectionId = "work" | "writing" | "about" | "resume" | "site";

type AdminSection = { id: AdminSectionId; label: string; to: string };

/** The bar's links. Work and Writing are lists on /admin itself, so they link to headings there. */
export const ADMIN_SECTIONS: readonly AdminSection[] = [
  { id: "work", label: "Work", to: "/admin#work" },
  { id: "writing", label: "Writing", to: "/admin#writing" },
  { id: "about", label: "About", to: "/admin/about" },
  { id: "resume", label: "Resume", to: "/admin/resume" },
  { id: "site", label: "Site", to: "/admin/site" },
];

/** The section a page belongs to. /admin opens on the Work list, so that is its section unless the hash says Writing. */
export function currentSection(path: string, hash: string): AdminSectionId | null {
  const [root, section] = path.toLowerCase().split("/").filter(Boolean);
  if (root !== "admin") return null;
  if (section === undefined) return hash === "#writing" ? "writing" : "work";
  return ADMIN_SECTIONS.find(({ id }) => id === section)?.id ?? null;
}
