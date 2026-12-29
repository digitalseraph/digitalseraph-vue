import { toRaw } from "vue";
import type { FieldKind, FieldNode } from "./schemaFields";

// The form reads the caller's data as it is given, so a reactive value stays tracked, and copies the raw
// data along the changed path only. What it emits is plain: structuredClone and postMessage accept it.

/** The value as an object, or an empty one when a draft holds something else there. */
export function asRecord(value: unknown): Record<string, unknown> {
  const isRecord = typeof value === "object" && value !== null && !Array.isArray(value);
  return isRecord ? (value as Record<string, unknown>) : {};
}

export function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

const LEFT_OUT_WHEN_EMPTY: readonly FieldKind[] = ["text", "textarea", "number", "date", "object"];

/** Whether clearing the field removes it from the data. An optional boolean or list is always kept as it is. */
export const canBeLeftOut = (node: FieldNode): boolean => node.optional && LEFT_OUT_WHEN_EMPTY.includes(node.kind);

function isEmpty(node: FieldNode, value: unknown): boolean {
  switch (node.kind) {
    case "object":
      return (node.fields ?? []).every((field) => isEmpty(field, asRecord(value)[field.key]));
    case "stringList":
    case "objectList":
      return asList(value).length === 0;
    case "boolean":
      return !value;
    default:
      return value === undefined || value === null || value === "";
  }
}

/** A copy of `record` with the field set, or without it when it has no value or is optional and empty. */
export function withField(record: Record<string, unknown>, node: FieldNode, value: unknown): Record<string, unknown> {
  const raw = toRaw(record);
  const { [node.key]: _old, ...rest } = raw;
  const isLeftOut = value === undefined || (canBeLeftOut(node) && isEmpty(node, value));
  return isLeftOut ? rest : { ...raw, [node.key]: value };
}

export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  return list.toSpliced(from, 1).toSpliced(to, 0, list[from]!);
}

/** The number a text reads as, undefined for a blank one. Anything else stays the text, so the schema reports it. */
export function parseNumber(text: string): number | string | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return undefined;
  return /^-?\d+(\.\d+)?$/.test(trimmed) ? Number(trimmed) : text;
}
