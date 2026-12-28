import { createShikiHighlighter, parseMarkdown, rehypeHighlight } from "@nuxtjs/mdc/runtime";
import { fromHast } from "minimark/hast";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import type { z } from "zod";
import themeJson from "../../app/assets/shiki/digitalseraph-dark.json";
import type { MinimarkBody } from "../../shared/types/content";

// The langs the file-based build highlighted, so published bodies match the imported ones.
// Loaded lazily by the highlighter, so a cold isolate that never renders code skips them.
const LANGS = [
  () => import("shiki/langs/ts.mjs"),
  () => import("shiki/langs/js.mjs"),
  () => import("shiki/langs/vue.mjs"),
  () => import("shiki/langs/bash.mjs"),
  () => import("shiki/langs/shell.mjs"),
  () => import("shiki/langs/css.mjs"),
  () => import("shiki/langs/html.mjs"),
  () => import("shiki/langs/json.mjs"),
  () => import("shiki/langs/yaml.mjs"),
  () => import("shiki/langs/md.mjs"),
  () => import("shiki/langs/diff.mjs"),
];

// Shiki mutates the theme it is given; keep the imported JSON pristine.
const theme = structuredClone(themeJson);
const themes = { default: theme.name };

// One highlighter per isolate: it creates and caches its Shiki core on first use.
const highlighter = createShikiHighlighter({
  themes: [theme as never],
  langs: LANGS,
});

/** Deeper than any real post: past this, the recursive stages of the parser can run out of stack. */
export const MAX_DEPTH = 100;

/** Raised for any Markdown the renderer cannot handle; the message is safe to show the author. */
export class MarkdownError extends Error {
  constructor() {
    super("The Markdown could not be rendered. Check for very deeply nested quotes or lists.");
    this.name = "MarkdownError";
  }
}

/** The issue the editor shows next to the Markdown field when a body cannot be rendered. */
export const markdownIssue = (error: MarkdownError): z.core.$ZodIssue => ({
  code: "custom",
  path: ["bodyMd"],
  message: error.message,
  input: undefined,
});

type HastNode = { children?: HastNode[] };

/** Every node below and including `root`. Iterative, so a deep tree cannot overflow the stack. */
function* walk<T extends { children?: T[] }>(root: T): Generator<T> {
  const pending = [root];
  for (let node = pending.pop(); node; node = pending.pop()) {
    yield node;
    for (const child of node.children ?? []) pending.push(child);
  }
}

/**
 * First rehype step: rejects a tree nested deeper than MAX_DEPTH. Iterative, so it cannot overflow itself,
 * and a throw here reaches the caller; later stages recurse over the tree.
 */
function limitDepth() {
  return (tree: HastNode): void => {
    const pending: [HastNode, number][] = [[tree, 0]];
    for (let item = pending.pop(); item; item = pending.pop()) {
      const [node, depth] = item;
      if (depth > MAX_DEPTH) throw new RangeError("Markdown is nested too deeply");
      for (const child of node.children ?? []) pending.push([child, depth + 1]);
    }
  };
}

type CompilerHost = { Compiler?: (tree: unknown, file: { data: Record<string, unknown> }) => unknown };

/**
 * Wraps the compiler so a throw there is kept in `file.data.compileError` and rethrown by `renderMarkdown`.
 * The parser runs the compiler inside unified's callback, where a throw is an unhandled rejection and the
 * render never settles.
 */
export function guardCompiler(this: CompilerHost): void {
  const compile = this.Compiler;
  if (!compile) return;
  this.Compiler = (tree, file) => {
    try {
      return compile(tree, file);
    } catch (error) {
      file.data.compileError = error;
      return { body: { type: "root", children: [] } };
    }
  };
}

// The site has no content components: MDC syntax (`::block`, `:inline`, `{attrs}`, `{{ binding }}`) stays literal text.
const REMARK_PLUGINS = { "remark-mdc": false as const };

type MdastNode = { type: string; value?: string; lang?: string | null; meta?: string | null; children?: MdastNode[] };

// Parents whose children are blocks: text directly inside one needs a paragraph, or the parser drops it at the top level.
const BLOCK_PARENTS = new Set(["root", "blockquote", "listItem", "footnoteDefinition"]);

/** Remark step: raw HTML is not supported, so it becomes the literal text the author typed. */
function showHtmlAsText() {
  return (tree: MdastNode): void => {
    for (const node of walk(tree)) {
      if (!node.children) continue;
      node.children = node.children.map((child) => {
        if (child.type !== "html") return child;
        const text = { type: "text", value: child.value };
        return BLOCK_PARENTS.has(node.type) ? { type: "paragraph", children: [text] } : text;
      });
    }
  };
}

// More highlighted lines than any real fence has; keeps thousands of overlapping ranges from adding up.
const MAX_HIGHLIGHTS = 10_000;

/** The ranges the fence handler expands: `Number()` on each side of the first `-`, with 0 for what is not a number. */
const readRanges = (group: string): { first: number; last: number }[] =>
  group
    .split(",")
    .filter(Boolean)
    .map((token) => {
      const [start, end] = token.split("-").map((side) => Number(side.trim()));
      return { first: start || 0, last: end || start || 0 };
    })
    .filter(({ first, last }) => last - first >= 0);

/** Limits the first `{...}` of a fence's info to `lineCount` lines. One that already fits stays exactly as typed. */
function boundHighlights(info: string, lineCount: number): string {
  return info.replace(/\{([^}]*)\}/, (typed, group: string) => {
    const ranges = readRanges(group);
    const total = ranges.reduce((sum, { first, last }) => sum + (last - first + 1), 0);
    const overruns = ranges.some(({ first, last }) => last > first && last > lineCount);
    if (!overruns && total <= MAX_HIGHLIGHTS) return typed;

    const lines: number[] = [];
    let next = 1;
    // In order of their first line, so every line is visited once however much the ranges overlap.
    for (const { first, last } of ranges.sort((a, b) => a.first - b.first)) {
      for (next = Math.max(next, Math.ceil(first)); next <= Math.min(last, lineCount); next++) lines.push(next);
    }
    return `{${lines.join(",")}}`;
  });
}

/** Remark step before the fence handler, which expands `{1-9999999999}` into an array before any later step runs. */
function limitHighlights() {
  return (tree: MdastNode): void => {
    for (const node of walk(tree)) {
      if (node.type !== "code") continue;
      // The string the handler parses: a range can start in `lang` and end in `meta`.
      const info = `${node.lang || ""} ${node.meta || ""}`;
      // The handler adds a closing line break, which counts as one more line.
      const bounded = boundHighlights(info, (node.value ?? "").split("\n").length + 1);
      if (bounded !== info) Object.assign(node, { lang: bounded, meta: null });
    }
  };
}

// A backstop behind showHtmlAsText: GitHub-style sanitising plus what the site's Markdown output needs.
const defaultAttributes = defaultSchema.attributes ?? {};
const SAFE_SCHEMA = {
  ...defaultSchema,
  // remark-rehype already prefixes the footnote ids and the links to them; a second prefix would break the match.
  clobberPrefix: "",
  protocols: { ...defaultSchema.protocols, href: [...(defaultSchema.protocols?.href ?? []), "tel"] },
  attributes: {
    ...defaultAttributes,
    // An `id="__NUXT_DATA__"` or a `name="getElementById"` would break Nuxt's startup, so the only ids are the
    // generated footnote ones below. A label is percent-encoded there, so an id has punctuation but never a space.
    "*": (defaultAttributes["*"] ?? []).filter((attribute) => attribute !== "id" && attribute !== "name"),
    // `rel` and `target` come from rehype-external-links, which runs before the sanitizer.
    a: [...(defaultAttributes.a ?? []), "rel", "target", ["id", /^user-content-fnref-\S+$/]],
    li: [...(defaultAttributes.li ?? []), ["id", /^user-content-fn-\S+$/]],
    h2: [...(defaultAttributes.h2 ?? []), ["id", "footnote-label"]],
    // What the code fence handler puts on pre and code for the highlighter.
    pre: ["language", "filename", "highlights", "meta", "code", ["className", /^language-./]],
    code: [...(defaultAttributes.code ?? []), "__ignoreMap"],
  },
};

// Ids that page elements own: a heading with the same text would otherwise take them (`teleports` sits after the content).
const PAGE_IDS = new Set(["__nuxt", "teleports", "main"]);
const pageSafeId = (id: string): string => (PAGE_IDS.has(id) ? `${id}-section` : id);

type JsonNode = { type: string; tag?: string; props?: Record<string, unknown>; children?: JsonNode[] };
type TocLink = { id: string; children?: TocLink[] };

/** Heading ids come from the heading text after the sanitiser ran; keep them off the ids the page needs. */
function renameReservedIds(body: JsonNode, toc: { links: TocLink[] } | undefined): void {
  for (const { props } of walk(body)) {
    if (typeof props?.id === "string") props.id = pageSafeId(props.id);
  }
  for (const link of walk<TocLink>({ id: "", children: toc?.links })) link.id = pageSafeId(link.id);
}

// These follow the parser's own plugins. rehype-raw stays on although no raw HTML reaches it: it normalises the tree
// the way the imported bodies were (line breaks, task lists, footnotes). The highlighter runs after the sanitizer,
// so its classes and inline styles are kept.
const REHYPE_PLUGINS = {
  sanitize: { instance: rehypeSanitize, options: SAFE_SCHEMA },
  highlight: { instance: rehypeHighlight },
};

/**
 * Markdown to the stored minimark body: the parser, options and toc the imported bodies were built with.
 * Raw HTML is shown as typed text; `bodyMd` is stored as typed.
 * Every input either resolves or rejects with a MarkdownError.
 */
export async function renderMarkdown(markdown: string): Promise<MinimarkBody> {
  try {
    // A leading newline keeps a body that starts with `---` from being read as YAML front matter.
    const parsed = await parseMarkdown(`\n${markdown}`, {
      contentHeading: false,
      // parseMarkdown merges `highlight` into this plugin's options; the Nuxt module would normally register it.
      highlight: { highlighter, theme: themes },
      remark: { plugins: REMARK_PLUGINS },
      rehype: { plugins: REHYPE_PLUGINS },
      // The plugins are typed structurally (no hast or unified imports), so unified needs the cast.
      configs: [{ unified: { remark: (p) => p.use(showHtmlAsText as never).use(limitHighlights as never), rehype: (p) => p.use(limitDepth as never), post: (p) => p.use(guardCompiler as never) } }],
    });
    if (parsed.data.compileError) throw parsed.data.compileError;
    renameReservedIds(parsed.body as JsonNode, parsed.toc as { links: TocLink[] } | undefined);
    return { ...fromHast(parsed.body), toc: parsed.toc } as MinimarkBody;
  } catch (error) {
    // The name only: a parser message can quote the body.
    console.error("[renderMarkdown] failed:", error instanceof Error ? error.name : "unknown error");
    throw new MarkdownError();
  }
}
