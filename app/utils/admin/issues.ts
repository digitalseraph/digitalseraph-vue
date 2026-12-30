import type { Issue } from "#shared/types/admin";
import { asList, asRecord } from "./formValues";
import type { FieldNode } from "./schemaFields";

export { toIssues } from "#shared/issues";

export type IssueMessages = Record<string, string[]>;

export const pathKey = (path: Issue["path"]): string => path.join(".");

/** The messages for each dotted path, each message once per path. */
export function issuesByPath(issues: readonly Issue[]): IssueMessages {
  return issues.reduce<IssueMessages>((byPath, { path, message }) => {
    const key = pathKey(path);
    const messages = byPath[key] ?? [];
    return messages.includes(message) ? byPath : { ...byPath, [key]: [...messages, message] };
  }, {});
}

/** Whether the form for `data` shows a field, list, list item or group at `path`. */
export function hasControl(fields: FieldNode[], data: unknown, path: Issue["path"]): boolean {
  const [key, ...rest] = path;
  const node = fields.find((field) => field.key === key);
  if (!node) return false;
  if (rest.length === 0) return true;
  const value = asRecord(data)[node.key];
  if (node.kind === "choices") return true;
  if (node.kind === "object") return hasControl(node.fields ?? [], value, rest);
  if (node.kind !== "stringList" && node.kind !== "objectList") return false;
  const [index, ...inner] = rest;
  const items = asList(value);
  if (!(Number(index) < items.length)) return false;
  return inner.length === 0 || hasControl(node.fields ?? [], items[Number(index)], inner);
}

/** The value an issue is about, undefined where the data has none. */
export function valueAt(data: unknown, path: Issue["path"]): unknown {
  return path.reduce<unknown>((value, key) => (value as Record<string | number, unknown> | null | undefined)?.[key], data);
}
