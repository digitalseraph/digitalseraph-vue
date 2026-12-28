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

// What author HTML may contain: GitHub-style sanitising plus what the site's Markdown output needs.
// Elements outside the list lose their tag but keep their text; `strip` also removes the contents.
const SAFE_SCHEMA = {
  ...defaultSchema,
  // remark-rehype already prefixes footnote ids and links; prefixing again would break their match.
  clobberPrefix: "",
  strip: ["script", "style", "iframe", "frame", "frameset", "object", "embed", "applet", "noscript", "template", "title", "textarea", "select", "option"],
  protocols: { ...defaultSchema.protocols, href: [...(defaultSchema.protocols?.href ?? []), "tel"] },
  attributes: {
    ...defaultSchema.attributes,
    // `rel` and `target` come from rehype-external-links, which runs before the sanitizer.
    a: [...(defaultSchema.attributes?.a ?? []), "rel", "target"],
    // What the code fence handler puts on pre and code for the highlighter.
    pre: ["language", "filename", "highlights", "meta", "code", ["className", /^language-./]],
    code: [...(defaultSchema.attributes?.code ?? []), "__ignoreMap"],
  },
};

// Runs after rehype-raw (author HTML is parsed by then) and before the highlighter, so the highlighter's
// own classes and inline styles are added to clean nodes.
const REHYPE_PLUGINS = {
  sanitize: { instance: rehypeSanitize, options: SAFE_SCHEMA },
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
      configs: [{ unified: { rehype: (p) => p.use(limitDepth as never), post: (p) => p.use(guardCompiler as never) } }],
    });
    if (parsed.data.compileError) throw parsed.data.compileError;
    return { ...fromHast(parsed.body), toc: parsed.toc } as MinimarkBody;
  } catch (error) {
    // The name only: a parser message can quote the body.
    console.error("[renderMarkdown] failed:", error instanceof Error ? error.name : "unknown error");
    throw new MarkdownError();
  }
}
