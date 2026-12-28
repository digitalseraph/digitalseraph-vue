import { createShikiHighlighter, parseMarkdown, rehypeHighlight } from "@nuxtjs/mdc/runtime";
import { fromHast } from "minimark/hast";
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

/** Markdown to the stored minimark body: the parser, options and toc the imported bodies were built with. */
export async function renderMarkdown(markdown: string): Promise<MinimarkBody> {
  const parsed = await parseMarkdown(markdown, {
    contentHeading: false,
    // parseMarkdown merges `highlight` into this plugin's options; the Nuxt module would normally register it.
    highlight: { highlighter, theme: themes },
    rehype: { plugins: { highlight: { instance: rehypeHighlight } } },
  });
  return { ...fromHast(parsed.body), toc: parsed.toc } as MinimarkBody;
}
