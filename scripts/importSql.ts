import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import type { ZodType } from "zod";
import { aboutSchema, resumeSchema, siteSchema, workSchema, writingSchema } from "../shared/schemas";
import { renderMarkdown } from "../server/utils/markdown";

type Table = "about" | "site" | "resume" | "work" | "writing";

/** One upsert: `values` maps column names to JS values, `key` is the conflict column. */
export type ImportRow = { table: Table; key: "id" | "slug"; values: Record<string, unknown> };

const SINGLETON_ID = 1;
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

/** Splits a markdown file into its YAML frontmatter and body. */
function splitFrontmatter(text: string): { meta: Record<string, unknown>; body: string } {
  const match = FRONTMATTER.exec(text);
  if (!match) throw new Error("missing frontmatter");
  return { meta: parseYaml(match[1]!) ?? {}, body: match[2]!.trim() };
}

const markdownFiles = async (dir: string) =>
  (await readdir(dir).catch(() => [])).filter((name) => name.endsWith(".md")).sort();

type Collector = { errors: string[]; now: number };

/** Parses `data` with `schema`, recording a readable error for `path` instead of throwing. */
function validate<T>(schema: ZodType<T>, data: unknown, path: string, c: Collector): T | undefined {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const issues = result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
  c.errors.push(`${path}\n${issues.map((i) => `  - ${i}`).join("\n")}`);
  return undefined;
}

/** Reads and parses one file, recording any failure against its `path`. */
async function readParsed<T>(root: string, path: string, c: Collector, parse: (text: string) => T): Promise<T | undefined> {
  try {
    // A CRLF checkout must not leak `\r` into stored bodies and strings.
    return parse((await readFile(join(root, path), "utf8")).replace(/\r\n?/g, "\n"));
  } catch (error) {
    c.errors.push(`${path}\n  - ${error instanceof Error ? error.message : String(error)}`);
    return undefined;
  }
}

/** The status columns: a published row has `data`, a draft keeps it only in `draft`. */
function stateColumns<T>(isDraft: boolean, data: T, bodyMd: string | undefined, now: number) {
  return isDraft
    ? { status: "draft", draft: { data, bodyMd }, draft_updated_at: now, published_at: null }
    : { status: "published", draft: null, draft_updated_at: null, published_at: now };
}

async function singletonRows(root: string, c: Collector): Promise<ImportRow[]> {
  const rows: ImportRow[] = [];
  const published = { draft: null, draft_updated_at: null, published_at: c.now };

  const about = await readParsed(root, "about.md", c, splitFrontmatter);
  const aboutData = about && validate(aboutSchema, about.meta, "about.md", c);
  if (about && aboutData) {
    const bodyAst = await renderMarkdown(about.body);
    rows.push({
      table: "about",
      key: "id",
      values: { id: SINGLETON_ID, data: aboutData, ...published, body_md: about.body, body_ast: bodyAst },
    });
  }
  for (const [table, file, schema] of [["site", "site.yml", siteSchema], ["resume", "resume.yml", resumeSchema]] as const) {
    const raw = await readParsed(root, file, c, parseYaml);
    const data = raw !== undefined && validate(schema as ZodType, raw, file, c);
    if (data) rows.push({ table, key: "id", values: { id: SINGLETON_ID, data, ...published } });
  }
  return rows;
}

/** Work and writing share the layout: a published folder, plus drafts for writing. */
async function collectionRows(root: string, c: Collector): Promise<ImportRow[]> {
  const rows: ImportRow[] = [];
  const sources = [
    { table: "work", dir: "work", schema: workSchema, inDrafts: false },
    { table: "writing", dir: "writing", schema: writingSchema, inDrafts: false },
    { table: "writing", dir: "writing/_drafts", schema: writingSchema, inDrafts: true },
  ] as const;

  for (const { table, dir, schema, inDrafts } of sources) {
    for (const name of await markdownFiles(join(root, dir))) {
      const path = `${dir}/${name}`;
      const file = await readParsed(root, path, c, splitFrontmatter);
      const data = file && validate(schema as ZodType, file.meta, path, c);
      if (!file || !data) continue;

      const isDraft = inDrafts || file.meta.draft === true;
      const bodyAst = await renderMarkdown(file.body);
      // A draft keeps everything in `draft`; published columns stay empty until it is published.
      const published = isDraft ? {} : { ...(data as object), body_md: file.body, body_ast: bodyAst };
      rows.push({
        table,
        key: "slug",
        values: {
          slug: name.replace(/\.md$/, ""),
          ...nullColumns(table),
          ...published,
          ...stateColumns(isDraft, data, file.body, c.now),
        },
      });
    }
  }
  return rows;
}

const COLUMNS: Record<"work" | "writing", string[]> = {
  work: ["title", "year", "role", "stack", "cover", "featured", "summary", "links", "body_md", "body_ast"],
  writing: ["title", "date", "tags", "excerpt", "body_md", "body_ast"],
};

/** Every published column set to null, so a re-import of a row that turned into a draft clears them. */
const nullColumns = (table: Table) => Object.fromEntries((COLUMNS[table as "work" | "writing"] ?? []).map((col) => [col, null]));

/** Reads every content file, validates it, and renders the bodies; throws one error naming every bad file. */
export async function readContentDir(dir: string): Promise<ImportRow[]> {
  const c: Collector = { errors: [], now: Date.now() };
  const rows = [...(await singletonRows(dir, c)), ...(await collectionRows(dir, c))];
  if (c.errors.length) throw new Error(`Invalid content in ${dir}:\n${c.errors.join("\n")}`);
  return rows;
}

function literal(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "boolean") return value ? "1" : "0";
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error(`Cannot write non-finite number ${value}`);
    return String(value);
  }
  const text = typeof value === "string" ? value : JSON.stringify(value);
  if (text.includes("\0")) throw new Error("Cannot write a NUL character into SQL");
  return `'${text.replaceAll("'", "''")}'`;
}

/** One idempotent upsert per row, so re-running the import gives the same state. */
export function toImportStatements(rows: ImportRow[]): string[] {
  return rows.map(({ table, key, values }) => {
    const columns = Object.keys(values);
    const updates = columns.filter((col) => col !== key).map((col) => `${col} = excluded.${col}`);
    return (
      `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map((col) => literal(values[col])).join(", ")}) ` +
      `ON CONFLICT(${key}) DO UPDATE SET ${updates.join(", ")}`
    );
  });
}

export const toImportSql = (rows: ImportRow[]): string => toImportStatements(rows).join(";\n") + ";\n";
