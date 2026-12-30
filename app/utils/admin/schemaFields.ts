import type { z } from "zod";
import { THEME_LABELS } from "#shared/themeIds";
import type { ContentType } from "#shared/types/content";
import { withField } from "./formValues";

export type FieldKind =
  | "text"
  | "textarea"
  | "number"
  | "date"
  | "boolean"
  | "select"
  | "choices"
  | "stringList"
  | "objectList"
  | "object";

export type FieldNode = {
  key: string;
  /** Where the field sits in the schema: a list's items are the segment "[]", since they share one description. */
  path: (string | number)[];
  label: string;
  kind: FieldKind;
  optional: boolean;
  /** The choices of a select, or of a list that takes some of them. */
  options?: readonly string[];
  /** What a choice is called, where its value is not meant for reading. */
  optionLabels?: Readonly<Record<string, string>>;
  /** A sentence for the author; only `choices` shows it. */
  help?: string;
  /** The control of a stringList's items. */
  itemKind?: "text" | "textarea";
  /** The fields of an object, or of one item of an objectList. */
  fields?: FieldNode[];
};

/** Keyed by dotted path, with `[]` for a list's items: `experience[].bullets[]`. */
export type FieldHints = Record<string, Partial<Pick<FieldNode, "kind" | "label" | "help" | "optionLabels">>>;

/** What a schema cannot say about its fields. */
export const FIELD_HINTS: Record<ContentType, FieldHints> = {
  about: {
    summary: { kind: "textarea" },
    "portrait.src": { label: "Image path" },
    "portrait.alt": { label: "Image description" },
  },
  work: { cover: { label: "Cover image path" }, summary: { kind: "textarea" } },
  writing: { date: { kind: "date" }, excerpt: { kind: "textarea" } },
  site: {
    theme: { label: "Site theme", optionLabels: THEME_LABELS },
    themes: {
      label: "Themes visitors can choose",
      optionLabels: THEME_LABELS,
      help: "The site theme is always one of them. With only that one, visitors see no theme menu.",
    },
    board: { label: "Departures board" },
  },
  // The pages put https://github.com/ and https://linkedin.com/in/ in front of the usernames.
  resume: {
    "header.github": { label: "GitHub username" },
    "header.linkedin": { label: "LinkedIn username" },
    summary: { kind: "textarea" },
    "experience[].bullets[]": { kind: "textarea" },
    "contact.github": { label: "GitHub username" },
    "contact.linkedin": { label: "LinkedIn username" },
  },
};

type Path = FieldNode["path"];

export const hintKey = (path: Path): string => path.join(".").replaceAll(".[]", "[]");

/** `bodyMd` reads "Body md". */
export function labelFor(key: string): string {
  const words = key.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`);
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The form fields of a content schema, in schema order. Throws on a type the form has no control for,
 * so a new schema field fails a test and not the editor.
 */
export function describeSchema(schema: z.ZodObject, hints: FieldHints = {}): FieldNode[] {
  return describeShape(schema, [], hints);
}

function describeShape(schema: z.core.$ZodObject, path: Path, hints: FieldHints): FieldNode[] {
  return Object.entries(schema._zod.def.shape).map(([key, field]) => {
    const fieldPath = [...path, key];
    const { inner, optional } = unwrap(field);
    const base = { key, path: fieldPath, label: labelFor(key), optional };
    return { ...base, ...describeType(inner, fieldPath, hints), ...hints[hintKey(fieldPath)] };
  });
}

function unwrap(schema: z.core.$ZodType): { inner: z.core.$ZodType; optional: boolean } {
  const { def } = (schema as z.core.$ZodTypes)._zod;
  const isWrapped = def.type === "optional" || def.type === "default";
  return isWrapped ? { inner: unwrap(def.innerType).inner, optional: true } : { inner: schema, optional: false };
}

type TypePart = Pick<FieldNode, "kind" | "options" | "itemKind" | "fields">;

function describeType(schema: z.core.$ZodType, path: Path, hints: FieldHints): TypePart {
  const { def } = (schema as z.core.$ZodTypes)._zod;
  switch (def.type) {
    case "string":
      return { kind: "text" };
    case "number":
    case "boolean":
      return { kind: def.type };
    case "enum":
      return { kind: "select", options: Object.values(def.entries).map(String) };
    case "object":
      return { kind: "object", fields: describeShape(schema as z.core.$ZodObject, path, hints) };
    case "array":
      return describeList(def.element, [...path, "[]"], hints);
    default:
      throw new Error(`Unsupported schema type ${def.type} at ${hintKey(path)}`);
  }
}

function describeList(element: z.core.$ZodType, path: Path, hints: FieldHints): TypePart {
  const item = describeType(element, path, hints);
  if (item.kind === "object") return { kind: "objectList", fields: item.fields };
  if (item.kind === "select") return { kind: "choices", options: item.options };
  if (item.kind === "text") {
    return { kind: "stringList", itemKind: hints[hintKey(path)]?.kind === "textarea" ? "textarea" : "text" };
  }
  throw new Error(`Unsupported schema type ${(element as z.core.$ZodTypes)._zod.def.type} at ${hintKey(path)}`);
}

/** What a new list item starts with. A number and a choice start unset, so a missing one is reported and not guessed. */
export function emptyValue(node: FieldNode): unknown {
  switch (node.kind) {
    case "number":
    case "select":
    case "choices":
      return undefined;
    case "boolean":
      return false;
    case "stringList":
    case "objectList":
      return [];
    case "object":
      return emptyRecord(node.fields ?? []);
    default:
      return "";
  }
}

export function emptyRecord(fields: FieldNode[]): Record<string, unknown> {
  return fields.reduce<Record<string, unknown>>((record, field) => withField(record, field, emptyValue(field)), {});
}

export const optionLabel = (node: FieldNode, option: string): string => node.optionLabels?.[option] ?? option;

/** What one item of a list is called: "Bullet" for Bullets, "Stack item" for Stack. */
export const itemNameFor = (listLabel: string): string =>
  listLabel.endsWith("s") ? listLabel.slice(0, -1) : `${listLabel} item`;
