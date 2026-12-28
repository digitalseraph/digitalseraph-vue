import { createShikiHighlighter, parseMarkdown, rehypeHighlight } from "@nuxtjs/mdc/runtime";
import { fromHast } from "minimark/hast";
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

/** Raised for any Markdown the renderer cannot handle; the message is safe to show the author. */
export class MarkdownError extends Error {
  constructor() {
    super("The Markdown could not be rendered. Check the :: component blocks, {attributes} and any deeply nested quotes or lists.");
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

// Raw HTML that takes over a page without any script: redirects, external loads, page-wide CSS, form posts.
const BANNED_TAGS = new Set(["script", "style", "link", "meta", "base", "iframe", "frame", "frameset", "object", "embed", "form"]);
// MDC kebab-cases a Pascal case tag (`IFrame` is `i-frame`), so hyphens are ignored when matching.
const isBannedTag = (tag: string): boolean => BANNED_TAGS.has(tag.toLowerCase().replaceAll("-", ""));
// `style`, `:style` and `v-bind:style`, whatever the case.
const isStyleProp = (name: string): boolean => /^(:|v-bind:)?style$/i.test(name);
// The highlighter only writes custom properties like `--shiki-default:#22C55E`; nothing else is let through.
const SHIKI_STYLE = /^(--shiki-[\w-]+:\s*[#\w-]+;?\s*)+$/;

type MinimarkNode = string | [string | null, Record<string, unknown>, ...unknown[]];

function cleanProps(props: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(props)) {
    const isHighlighterStyle = name === "style" && typeof value === "string" && SHIKI_STYLE.test(value);
    if (!isStyleProp(name) || isHighlighterStyle) clean[name] = value;
  }
  return clean;
}

/** The node's children without banned elements, with author styles removed at every depth. */
function cleanNode(node: unknown): unknown[] {
  if (!Array.isArray(node)) return [node];
  const [tag, props, ...children] = node as Exclude<MinimarkNode, string>;
  if (typeof tag === "string" && isBannedTag(tag)) return [];
  return [[tag, cleanProps(props), ...children.flatMap(cleanNode)]];
}

/**
 * Markdown to the stored minimark body: the parser, options and toc the imported bodies were built with.
 * Raw HTML that can take over a page is dropped here, so preview and publish stay equal; `bodyMd` is stored as typed.
 */
export async function renderMarkdown(markdown: string): Promise<MinimarkBody> {
  try {
    // A leading newline keeps a body that starts with `---` from being read as YAML front matter.
    const parsed = await parseMarkdown(`\n${markdown}`, {
      contentHeading: false,
      // parseMarkdown merges `highlight` into this plugin's options; the Nuxt module would normally register it.
      highlight: { highlighter, theme: themes },
      rehype: { plugins: { highlight: { instance: rehypeHighlight } } },
    });
    const body = fromHast(parsed.body);
    return { ...body, value: body.value.flatMap(cleanNode), toc: parsed.toc } as MinimarkBody;
  } catch (error) {
    // Name and message only: they say what failed, and the body text stays out of the logs.
    console.error("[renderMarkdown] failed:", error instanceof Error ? `${error.name}: ${error.message}` : "unknown error");
    throw new MarkdownError();
  }
}
