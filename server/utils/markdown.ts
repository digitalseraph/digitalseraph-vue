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

// A second instance for after rehype-raw: before it, nested HTML tags are still flat text in `raw` nodes.
// It must be a different function, or unified treats it as the same plugin and keeps only one place for it.
const limitDepthAfterRaw = () => limitDepth();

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

// Attributes that name an element or point at one. Author HTML never gets any: an `id="__NUXT_DATA__"` or a
// `name="getElementById"` shadows what Nuxt reads by id (document order, then name lookups on `document`).
const ID_ATTRIBUTES = new Set(["id", "name", "headers", "htmlFor", "useMap", "ariaDescribedBy", "ariaLabelledBy"]);
const withoutIdAttributes = (list: readonly unknown[] = []) =>
  list.filter((attribute) => !ID_ATTRIBUTES.has(Array.isArray(attribute) ? attribute[0] : attribute));
const defaultAttributes = Object.fromEntries(
  Object.entries(defaultSchema.attributes ?? {}).map(([tag, list]) => [tag, withoutIdAttributes(list)]),
) as NonNullable<typeof defaultSchema.attributes>;

// What author HTML may contain: GitHub-style sanitising plus what the site's Markdown output needs.
// Elements outside the list lose their tag but keep their text; `strip` also removes the contents.
const SAFE_SCHEMA = {
  ...defaultSchema,
  clobber: [],
  clobberPrefix: "",
  strip: ["script", "style", "iframe", "frame", "frameset", "object", "embed", "applet", "noscript", "template", "title", "textarea", "select", "option"],
  protocols: { ...defaultSchema.protocols, href: [...(defaultSchema.protocols?.href ?? []), "tel"] },
  attributes: {
    ...defaultAttributes,
    // `rel` and `target` come from rehype-external-links, which runs before the sanitizer. The footnote reference
    // and its label are the only ids that stay: remark-rehype generates them and the footnote links point at them.
    a: [...(defaultAttributes.a ?? []), "rel", "target", ["id", /^user-content-fnref-[\w.%~-]+$/], ["ariaDescribedBy", "footnote-label"]],
    li: [...(defaultAttributes.li ?? []), ["id", /^user-content-fn-[\w.%~-]+$/]],
    h2: [...(defaultAttributes.h2 ?? []), ["id", "footnote-label"]],
    // What the code fence handler puts on pre and code for the highlighter.
    pre: ["language", "filename", "highlights", "meta", "code", ["className", /^language-./]],
    code: [...(defaultAttributes.code ?? []), "__ignoreMap"],
  },
};

const INLINE_TAGS = new Set([
  "a", "abbr", "b", "bdi", "bdo", "br", "cite", "code", "del", "dfn", "em", "i", "img", "ins", "kbd", "mark", "q", "ruby", "rt", "rp",
  "s", "samp", "small", "span", "strike", "strong", "sub", "sup", "time", "tt", "u", "var", "wbr",
]);

type HastChild = { type: string; tagName?: string; value?: string; children?: HastChild[]; properties?: object };
const isBlank = (node: HastChild): boolean => node.type === "text" && !node.value?.trim();
const isInline = (node: HastChild): boolean => node.type === "text" || (node.type === "element" && INLINE_TAGS.has(node.tagName ?? ""));

/**
 * After sanitising, text and inline elements can sit loose at the top level (an unwrapped `<aside>` or `<figure>`),
 * and the parser drops top-level text. Each such run goes into a paragraph; blank text and blocks stay as they are.
 */
function wrapLooseInline() {
  return (tree: HastChild): void => {
    const out: HastChild[] = [];
    let run: HastChild[] = [];
    const flush = () => {
      const start = run.findIndex((n) => !isBlank(n));
      if (start === -1) return void out.push(...run);
      const end = run.length - [...run].reverse().findIndex((n) => !isBlank(n));
      out.push(...run.slice(0, start), { type: "element", tagName: "p", properties: {}, children: run.slice(start, end) }, ...run.slice(end));
    };
    for (const node of tree.children ?? []) {
      if (isInline(node)) run.push(node);
      else {
        flush();
        run = [];
        out.push(node);
      }
    }
    flush();
    tree.children = out;
  };
}

type MdastCode = { type: string; lang?: string | null; meta?: string | null; value?: string; children?: MdastCode[] };
// Work allowed per fence for highlight ranges; far more than a real fence needs.
const MAX_HIGHLIGHT_WORK = 100_000;

/** Highlight ranges clamped to the fence's lines, each line once; anything that is not `a` or `a-b` is dropped. */
function boundRanges(ranges: string, lineCount: number): string {
  const covered = new Set<number>();
  const kept: string[] = [];
  let work = 0;
  for (const token of ranges.split(",")) {
    const match = /^\s*(\d{1,10})\s*(?:-\s*(\d{1,10})\s*)?$/.exec(token);
    if (!match) continue;
    const start = Math.max(Number(match[1]), 1);
    const end = Math.min(Number(match[2] ?? match[1]), lineCount);
    if (start > end) continue;
    let first = -1;
    let last = -1;
    for (let line = start; line <= end && work < MAX_HIGHLIGHT_WORK; line++, work++) {
      if (covered.has(line)) continue;
      covered.add(line);
      first = first === -1 ? line : first;
      last = line;
    }
    if (first !== -1) kept.push(first === last ? String(first) : `${first}-${last}`);
  }
  return kept.join(",");
}

/**
 * Remark step before the fence handler, which expands `{1-9999999999}` into an array before any later step runs.
 * The handler reads the first `{...}` in `lang`, else in `meta`; that one is bounded.
 */
function limitHighlights() {
  return (tree: MdastCode): void => {
    const pending = [tree];
    for (let node = pending.pop(); node; node = pending.pop()) {
      pending.push(...(node.children ?? []));
      if (node.type !== "code") continue;
      const lineCount = (node.value?.split("\n").length ?? 0) + 1;
      const braces = /\{([^}]*)\}/;
      const field = braces.test(node.lang ?? "") ? "lang" : "meta";
      const text = node[field];
      if (text) node[field] = text.replace(braces, (_m, ranges: string) => `{${boundRanges(ranges, lineCount)}}`);
    }
  };
}

// Ids that page elements own: a heading with the same text would otherwise take them (`teleports` sits after the content).
const PAGE_IDS = new Set(["__nuxt", "teleports", "main"]);
const pageSafeId = (id: string): string => (PAGE_IDS.has(id) ? `${id}-section` : id);

type JsonNode = { type: string; tag?: string; props?: Record<string, unknown>; children?: JsonNode[] };
type TocLink = { id: string; children?: TocLink[] };

/** Heading ids come from the heading text after the sanitiser ran; keep them off the ids the page needs. */
function renameReservedIds(body: JsonNode, toc: { links: TocLink[] } | undefined): void {
  const pending = [body];
  for (let node = pending.pop(); node; node = pending.pop()) {
    pending.push(...(node.children ?? []));
    if (node.props && typeof node.props.id === "string") node.props.id = pageSafeId(node.props.id);
  }
  const links = [...(toc?.links ?? [])];
  for (let link = links.pop(); link; link = links.pop()) {
    link.id = pageSafeId(link.id);
    links.push(...(link.children ?? []));
  }
}

// Runs after rehype-raw (author HTML is parsed by then) and before the highlighter, so the highlighter's
// own classes and inline styles are added to clean nodes.
const REHYPE_PLUGINS = {
  "depth-after-raw": { instance: limitDepthAfterRaw },
  sanitize: { instance: rehypeSanitize, options: SAFE_SCHEMA },
  "wrap-loose-inline": { instance: wrapLooseInline },
  highlight: { instance: rehypeHighlight },
};

/**
 * Markdown to the stored minimark body: the parser, options and toc the imported bodies were built with.
 * Author HTML is reduced to an allow list, so preview and publish stay equal; `bodyMd` is stored as typed.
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
      configs: [{ unified: { remark: (p) => p.use(limitHighlights as never), rehype: (p) => p.use(limitDepth as never), post: (p) => p.use(guardCompiler as never) } }],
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
