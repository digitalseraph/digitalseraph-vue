import { describe, expect, it } from "vitest";
import { z } from "zod";
import { aboutSchema, resumeSchema, siteSchema, workSchema, writingSchema } from "#shared/schemas";
import { THEME_IDS } from "#shared/themeIds";
import type { ContentType } from "#shared/types/content";
import { FIELD_HINTS, describeSchema, emptyValue, hintKey, itemNameFor, labelFor, type FieldNode } from "~/utils/admin/schemaFields";

const SCHEMAS: Record<ContentType, z.ZodObject> = {
  about: aboutSchema,
  work: workSchema,
  writing: writingSchema,
  site: siteSchema,
  resume: resumeSchema,
};
const TYPES = Object.keys(SCHEMAS) as ContentType[];

const describeType = (type: ContentType) => describeSchema(SCHEMAS[type], FIELD_HINTS[type]);

/** The node at a dotted path of keys, through objects and list items alike. */
function nodeAt(type: ContentType, path: string): FieldNode {
  let fields: FieldNode[] | undefined = describeType(type);
  let node: FieldNode | undefined;
  for (const key of path.split(".")) {
    node = fields?.find((f) => f.key === key);
    fields = node?.fields;
  }
  if (!node) throw new Error(`no field ${path}`);
  return node;
}

const flatten = (fields: FieldNode[]): FieldNode[] => fields.flatMap((f) => [f, ...flatten(f.fields ?? [])]);

describe("describeSchema", () => {
  it.each(TYPES)("describes every content schema without throwing: %s", (type) => {
    expect(describeType(type).map((f) => f.key)).toEqual(Object.keys(SCHEMAS[type].shape));
  });

  // A renamed field would silently lose its hint.
  it.each(TYPES)("has no hint without a field: %s", (type) => {
    const known = flatten(describeType(type)).flatMap((f) => [hintKey(f.path), `${hintKey(f.path)}[]`]);
    expect(Object.keys(FIELD_HINTS[type]).filter((key) => !known.includes(key))).toEqual([]);
  });

  it("writing.date is a date field", () => {
    expect(nodeAt("writing", "date")).toEqual({
      key: "date",
      path: ["date"],
      label: "Date",
      kind: "date",
      optional: false,
    });
  });

  it("site.theme is a select over THEME_IDS", () => {
    expect(nodeAt("site", "theme")).toMatchObject({ kind: "select", options: THEME_IDS, optional: true });
  });

  it("site.themes is a choice of some of THEME_IDS", () => {
    expect(nodeAt("site", "themes")).toMatchObject({ kind: "choices", options: THEME_IDS, optional: true });
  });

  it("resume.experience is an object list whose bullets are a textarea string list", () => {
    const experience = nodeAt("resume", "experience");
    expect(experience.kind).toBe("objectList");
    expect(experience.fields?.find((f) => f.key === "bullets")).toEqual({
      key: "bullets",
      path: ["experience", "[]", "bullets"],
      label: "Bullets",
      kind: "stringList",
      itemKind: "textarea",
      optional: false,
    });
  });

  it("a string list's items are single-line text unless hinted", () => {
    expect(nodeAt("work", "stack")).toMatchObject({ kind: "stringList", itemKind: "text" });
    expect(nodeAt("resume", "skills.items")).toMatchObject({ kind: "stringList", itemKind: "text" });
  });

  it("work.cover is optional text", () => {
    expect(nodeAt("work", "cover")).toMatchObject({ kind: "text", optional: true });
  });

  it.each([
    ["work", "year", "number", false],
    ["work", "featured", "boolean", true],
    ["work", "links", "object", true],
    ["writing", "tags", "stringList", true],
    ["about", "summary", "textarea", false],
    ["work", "summary", "textarea", false],
    ["writing", "excerpt", "textarea", false],
    ["resume", "summary", "textarea", false],
  ] as const)("%s.%s is %s, optional: %s", (type, path, kind, optional) => {
    expect(nodeAt(type, path)).toMatchObject({ kind, optional });
  });

  it("labels the board Departures board", () => {
    expect(nodeAt("site", "board").label).toBe("Departures board");
  });

  it.each([
    ["resume", "header.github", "GitHub username"],
    ["resume", "header.linkedin", "LinkedIn username"],
    ["resume", "contact.github", "GitHub username"],
    ["resume", "contact.linkedin", "LinkedIn username"],
    ["work", "cover", "Cover image path"],
    ["about", "portrait.src", "Image path"],
    ["about", "portrait.alt", "Image description"],
  ] as const)("labels %s.%s %s", (type, path, label) => {
    expect(nodeAt(type, path).label).toBe(label);
  });

  it("throws on an unsupported type", () => {
    const schema = z.object({ x: z.union([z.string(), z.number()]) });
    expect(() => describeSchema(schema)).toThrow("Unsupported schema type union at x");
  });

  it("names the place of an unsupported type inside a list", () => {
    expect(() => describeSchema(z.object({ years: z.array(z.number()) }))).toThrow(
      "Unsupported schema type number at years[]",
    );
    expect(() => describeSchema(z.object({ jobs: z.array(z.object({ at: z.date() })) }))).toThrow(
      "Unsupported schema type date at jobs[].at",
    );
  });
});

describe("labelFor", () => {
  it.each([
    ["title", "Title"],
    ["bodyMd", "Body md"],
    ["draftUpdatedAt", "Draft updated at"],
  ])("%s reads %s", (key, label) => {
    expect(labelFor(key)).toBe(label);
  });
});

describe("itemNameFor", () => {
  it.each([
    ["Bullets", "Bullet"],
    ["Stack", "Stack item"],
  ])("one of %s is a %s", (list, item) => {
    expect(itemNameFor(list)).toBe(item);
  });
});

describe("emptyValue", () => {
  it("starts text and dates empty, numbers and choices unset, booleans off and lists empty", () => {
    expect(emptyValue(nodeAt("work", "title"))).toBe("");
    expect(emptyValue(nodeAt("about", "summary"))).toBe("");
    expect(emptyValue(nodeAt("writing", "date"))).toBe("");
    expect(emptyValue(nodeAt("work", "year"))).toBeUndefined();
    expect(emptyValue(nodeAt("site", "theme"))).toBeUndefined();
    expect(emptyValue(nodeAt("work", "featured"))).toBe(false);
    expect(emptyValue(nodeAt("work", "stack"))).toEqual([]);
    expect(emptyValue(nodeAt("resume", "experience"))).toEqual([]);
  });

  it("builds an object field by field and leaves out what has no value", () => {
    expect(emptyValue(nodeAt("about", "portrait"))).toStrictEqual({ src: "", alt: "" });
    expect(emptyValue({ ...nodeAt("resume", "experience"), kind: "object" })).toStrictEqual({
      role: "",
      company: "",
      location: "",
      start: "",
      end: "",
      bullets: [],
      tech: [],
      freelance: false,
    });
    // `field` is optional text and `year` a number.
    expect(emptyValue({ ...nodeAt("resume", "education"), kind: "object" })).toStrictEqual({
      school: "",
      location: "",
      degree: "",
    });
  });
});
