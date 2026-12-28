// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import theme from "../../app/assets/shiki/digitalseraph-dark.json";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { MAX_DEPTH, MarkdownError, guardCompiler, renderMarkdown } from "../../server/utils/markdown";

type TocLink = { id: string };

describe("renderMarkdown", () => {
  it("returns minimark with a toc", async () => {
    const body = await renderMarkdown("Intro.\n\n## The rewrite\n\nText.");
    expect(body.type).toBe("minimark");
    expect((body.toc?.links[0] as TocLink).id).toBe("the-rewrite");
  });

  it("highlights ts code with the site theme", async () => {
    const body = await renderMarkdown("```ts\nconst answer: number = 42;\nexport default answer;\n```");
    const out = JSON.stringify(body).toLowerCase();
    const colours = theme.tokenColors
      .map((t) => (t.settings as { foreground?: string }).foreground?.toLowerCase())
      .filter((c): c is string => !!c && c !== theme.colors["editor.foreground"]);
    expect(colours.some((c) => out.includes(c))).toBe(true);
  });

  it("adds rel to external links", async () => {
    const body = await renderMarkdown("[x](https://example.com)");
    expect(JSON.stringify(body)).toMatch(/"rel":\[[^\]]*"nofollow"/);
  });

  it("keeps inline html", async () => {
    const body = await renderMarkdown("Press <kbd>K</kbd> to open.");
    expect(JSON.stringify(body)).toContain('["kbd",{},"K"]');
  });
});

const render = async (markdown: string): Promise<string> => JSON.stringify((await renderMarkdown(markdown)).value);

describe("renderMarkdown front matter", () => {
  it.each([
    ["a rule then bold text then a rule", "---\n**Update:** this post moved.\n\n---\n\nBody", ["Update:", "this post moved.", "Body"]],
    ["a sentence between two rules", "---\nJust a sentence.\n---\n\nBody", ["Just a sentence.", "Body"]],
    ["CRLF line endings", "---\r\nJust a sentence.\r\n---\r\n\r\nBody", ["Just a sentence.", "Body"]],
  ])("keeps %s", async (_name, markdown, texts) => {
    const out = await render(markdown);
    for (const text of texts) expect(out).toContain(text);
  });

  it("renders the two rules of the first case", async () => {
    expect((await render("---\n**Update:** x\n\n---\n\nBody")).match(/\["hr"/g)).toHaveLength(2);
  });

  it("renders a body that is only ---", async () => {
    expect(await render("---")).toBe('[["hr",{}]]');
  });
});

describe("renderMarkdown failures", () => {
  afterEach(() => vi.restoreAllMocks());

  it("logs only the error's name, never the body or the parser's message", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(renderMarkdown(">".repeat(MAX_DEPTH + 1) + " PRIVATE-DRAFT-WORDS")).rejects.toBeInstanceOf(MarkdownError);
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain("PRIVATE-DRAFT-WORDS");
    expect(JSON.stringify(log.mock.calls)).toContain("RangeError");
  });

  it("words the error for the author without MDC syntax", () => {
    expect(new MarkdownError().message).toMatch(/could not be rendered/);
    expect(new MarkdownError().message).not.toMatch(/::|attribute|component/i);
  });

  it("sets 100 as the depth limit", () => {
    expect(MAX_DEPTH).toBe(100);
  });
});

/** Settles to "ok" or the error; a render that never settles fails the test by timeout. */
const settle = (markdown: string): Promise<"ok" | unknown> => renderMarkdown(markdown).then(() => "ok", (e: unknown) => e);

describe("renderMarkdown always settles", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("renders 50 nested quotes", async () => {
    expect(await settle(">".repeat(50) + " deep")).toBe("ok");
  });

  it.each([101, 2000, 2500, 5000])("rejects %i nested quotes with a MarkdownError", async (depth) => {
    expect(await settle(">".repeat(depth) + " deep")).toBeInstanceOf(MarkdownError);
  });

  it("settles for the :href body that threw inside the compile callback", async () => {
    const out = await settle('<a :href=\'{"toString":1,"valueOf":1}\'>x</a>');
    expect(out === "ok" || out instanceof MarkdownError).toBe(true);
  });

  it("the compile guard turns a throw in the compiler into data, not an unhandled rejection", async () => {
    const forceThrow = function (this: { Compiler?: unknown }) {
      this.Compiler = () => {
        throw new TypeError("forced");
      };
    };
    const file = await unified().use(remarkParse).use(forceThrow).use(guardCompiler).process("x");
    expect(file.data.compileError).toBeInstanceOf(TypeError);
  });
});

/** Every element tag and every prop name in a rendered body. */
function inventory(value: unknown[]): { tags: string[]; props: string[] } {
  const tags: string[] = [];
  const props: string[] = [];
  const walk = (node: unknown) => {
    if (!Array.isArray(node)) return;
    const [tag, attrs, ...children] = node as [string, Record<string, unknown>, ...unknown[]];
    tags.push(tag);
    props.push(...Object.keys(attrs));
    children.forEach(walk);
  };
  value.forEach(walk);
  return { tags, props };
}
const inventoryOf = async (markdown: string) => inventory((await renderMarkdown(markdown)).value);
const textOf = (value: unknown): string => JSON.stringify(value);
/** The text nodes of a body, in order. */
const plainText = (node: unknown): string =>
  typeof node === "string" ? node : Array.isArray(node) ? node.slice(2).map(plainText).join("") : "";

const NEVER_A_TAG = /frame|style|link|meta|object|embed|form|script|base|svg|animate|binding|template/;

describe("renderMarkdown allows only safe HTML", () => {
  it.each(["i_frame", "sty_le", "li_nk", "me_ta", "fr_ame", "frame_set", "ob_ject", "em_bed", "fo_rm"])(
    "drops <%s> although MDCRenderer would turn it into a real element",
    async (tag) => {
      const { tags } = await inventoryOf(`<div><${tag} src="/x" action="https://evil.example">inner</${tag}></div>`);
      expect(tags.filter((t) => NEVER_A_TAG.test(t))).toEqual([]);
    },
  );

  it.each(["script", "style", "link", "meta", "base", "iframe", "frame", "frameset", "object", "embed", "form", "SCRIPT", "IFrame"])(
    "drops <%s> with its contents",
    async (tag) => {
      const out = await renderMarkdown(`<${tag} src="https://evil.example">inner-text</${tag}>\n\nAfter`);
      expect(inventory(out.value).tags.filter((t) => NEVER_A_TAG.test(t))).toEqual([]);
      expect(textOf(out.value)).toContain("After");
      // The parser itself drops <frame> and <frameset> tags and `IFrame` becomes the unknown `i-frame`: their text stays, as text.
      if (!["link", "meta", "base", "embed", "form", "frame", "frameset", "IFrame"].includes(tag)) expect(textOf(out.value)).not.toContain("inner-text");
    },
  );

  it("keeps the ordinary text of a <form>, but not of form controls", async () => {
    const out = textOf((await renderMarkdown("<div><form><label>Name</label><textarea>stray</textarea><select><option>pick</option></select></form></div>")).value);
    expect(out).toContain("Name");
    expect(out).not.toMatch(/stray|pick/);
  });

  it.each([
    ["v-bind with a style key", `<div v-bind='{"style":"position:fixed;inset:0"}'>x</div>`],
    ["v-bind with a Style key", `<div v-bind='{"Style":"position:fixed;inset:0"}'>x</div>`],
    ["v-model:style", `<div v-model:style="position:fixed;inset:0">x</div>`],
    ["a style attribute", `<div style="position:fixed;inset:0">x</div>`],
    ["an upper case STYLE", `<div STYLE="position:fixed;inset:0">x</div>`],
    ["a class", `<div class="fixed inset-0">x</div>`],
    ["a bound :style", `<div :style="{position:'fixed'}">x</div>`],
    ["an @click", `<div @click="alert(1)">x</div>`],
    ["an onclick", `<div onclick="alert(1)">x</div>`],
  ])("drops every prop of %s", async (_name, markdown) => {
    const { tags, props } = await inventoryOf(markdown);
    expect(tags).toContain("div");
    expect(props.filter((p) => /^(style|class|on|:|@|v-|v_)/i.test(p) || /^(vbind|vmodel)/i.test(p))).toEqual([]);
  });

  it.each([
    ["the component renderer with a body", `::m-d-c-renderer{:body='{"type":"root","children":[{"type":"element","tag":"iframe","props":{"src":"https://evil.example"},"children":[]}]}'}`],
    ["the component renderer with a tag", `::m-d-c-renderer{tag="iframe" src="https://evil.example" :body='{"type":"root","children":[]}'}`],
    ["an inline v-bind", `[x]{v-bind='{"style":"position:fixed"}'}`],
    ["a block v-bind", `::note{v-bind='{"Style":"position:fixed"}'}\nhi\n::`],
    ["a model:style", `[x]{v-model:style="position:fixed"}`],
  ])("treats MDC syntax as text: %s", async (_name, markdown) => {
    // The parser warns about the unsafe-looking auto-link it finds in some of these; that is the point.
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const out = await renderMarkdown(markdown);
    const { tags, props } = inventory(out.value);
    // A URL inside the text may be auto-linked; nothing else becomes an element.
    expect(tags.filter((t) => t !== "p" && t !== "a")).toEqual([]);
    expect(props.filter((p) => !["href", "rel", "target"].includes(p))).toEqual([]);
    expect(plainText(["root", {}, ...out.value])).toContain(markdown.slice(0, 10));
  });

  it("drops <svg> with a style and an animation", async () => {
    const out = await renderMarkdown('<svg style="position:fixed"><style>*{display:none}</style><animate attributeName="x" values="javascript:alert(1)"/><rect width="1"/></svg>');
    const { tags, props } = inventory(out.value);
    expect(tags.filter((t) => NEVER_A_TAG.test(t) || t === "rect")).toEqual([]);
    expect(props).toEqual([]);
    expect(textOf(out.value)).not.toMatch(/display|javascript/);
  });

  it("drops javascript: and data: links and keeps safe ones", async () => {
    const out = textOf((await renderMarkdown('[a](javascript:alert(1)) [b](data:text/html,x) [c](https://example.com) [d](/work/01-jump) [e](#top) [f](mailto:a@b.co)')).value);
    expect(out).not.toMatch(/javascript:|data:text/);
    for (const href of ["https://example.com", "/work/01-jump", "#top", "mailto:a@b.co"]) expect(out).toContain(href);
  });

  it("keeps ordinary raw HTML", async () => {
    const out = await inventoryOf(
      "<kbd>K</kbd> <sup>2</sup> <sub>3</sub> a<br>b\n\n<details><summary>More</summary>hidden</details>\n\n<table><tr><td>cell</td></tr></table>",
    );
    for (const tag of ["kbd", "sup", "sub", "br", "details", "summary", "table", "td"]) expect(out.tags).toContain(tag);
  });

  it("keeps GFM tables, task lists and footnotes, and their links resolve", async () => {
    const out = await renderMarkdown("| a | b |\n|---|:-:|\n| 1 | 2 |\n\n- [x] done\n- [ ] todo\n\nNote[^1].\n\n[^1]: The note.");
    const { tags } = inventory(out.value);
    for (const tag of ["table", "thead", "th", "td", "input", "section", "sup"]) expect(tags).toContain(tag);
    const json = textOf(out.value);
    const ids = [...json.matchAll(/"id":"([^"]+)"/g)].map((m) => m[1]);
    const hrefs = [...json.matchAll(/"href":"#([^"]+)"/g)].map((m) => m[1]);
    expect(hrefs.length).toBeGreaterThan(1);
    for (const href of hrefs) expect(ids).toContain(href);
  });

  it("keeps heading ids and the toc", async () => {
    const out = await renderMarkdown("## The rewrite\n\nText.");
    expect(textOf(out.value)).toContain('"id":"the-rewrite"');
    expect(out.toc?.links).toHaveLength(1);
  });

  it("keeps a fence's language, filename and highlighted lines, and the highlighter's styles", async () => {
    const out = await renderMarkdown("```ts [app.ts] {2}\nconst a = 1;\nconst b = 2;\n```");
    const json = textOf(out.value);
    for (const part of ['"language":"ts"', '"filename":"app.ts"', '"highlights":[2]', "language-ts", "--shiki-default", "highlight"]) {
      expect(json).toContain(part);
    }
  });

  it.each([
    ["a time", "at 10:30", "at 10:30"],
    ["a colon word", ":word here", ":word here"],
    ["a component block", "::note\ntext\n::", "::note"],
    ["curly braces", "use {curly} here", "use {curly} here"],
    ["a mustache", "{{ 1 + 1 }} and {{ $route }}", "{{ 1 + 1 }} and {{ $route }}"],
  ])("renders %s as typed", async (_name, markdown, expected) => {
    const out = await renderMarkdown(markdown);
    expect(inventory(out.value).tags.filter((t) => t !== "p")).toEqual([]);
    expect(textOf(out.value)).toContain(expected);
    expect(textOf(out.value)).not.toContain("binding");
  });
});

describe("renderMarkdown never lets author HTML claim an id or a name", () => {
  const idish = /^(id|name|headers|htmlFor|for|useMap|usemap|ariaLabelledBy|ariaDescribedBy|aria-.*by)$/i;

  it.each([
    ["the Nuxt payload id", '<div id="__NUXT_DATA__">junk</div>'],
    ["an img name that shadows document.getElementById", '<img name="getElementById" src="/favicon.svg">'],
    ["an anchor name", '<a name="teleports" href="#x">x</a>'],
    ["ids on a table", '<table><tr><th id="h1">h</th><td headers="h1" id="__nuxt">c</td></tr></table>'],
    ["aria references", '<p id="p1" aria-labelledby="__nuxt" aria-describedby="teleports">t</p>'],
    ["a label for", '<label for="x">l</label><input id="x" name="y" type="checkbox">'],
  ])("drops every id-like prop of %s", async (_name, markdown) => {
    const { props } = await inventoryOf(`<div>${markdown}</div>`);
    expect(props.filter((p) => idish.test(p))).toEqual([]);
  });

  it("keeps the ids remark-rehype gives footnotes, and their links resolve", async () => {
    const out = await renderMarkdown("Note[^1] and again[^1].\n\n[^1]: The note.");
    const json = textOf(out.value);
    const ids = [...json.matchAll(/"id":"([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(expect.arrayContaining(["user-content-fn-1", "user-content-fnref-1", "footnote-label"]));
    for (const href of [...json.matchAll(/"href":"#([^"]+)"/g)].map((m) => m[1])) expect(ids).toContain(href);
  });

  it("gives an author who types a footnote id nothing but a duplicate anchor", async () => {
    const { props, tags } = await inventoryOf('<div id="user-content-fn-1">x</div><span id="user-content-fnref-1">y</span>');
    expect(tags).toContain("div");
    expect(props).not.toContain("id");
  });

  it.each(["teleports", "__nuxt", "main"])("does not let the heading %s take the id a page element has", async (text) => {
    const out = await renderMarkdown(`## ${text}\n\n<h3>${text}</h3>`);
    const ids = [...textOf(out.value).matchAll(/"id":"([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toHaveLength(2);
    expect(ids).not.toContain(text);
    expect((out.toc?.links as { id: string }[]).map((l) => l.id).every((id) => ids.includes(id))).toBe(true);
  });

  it("replaces an author heading id with the one made from its text", async () => {
    const out = await renderMarkdown('<h2 id="__nuxt">Title</h2>');
    expect(textOf(out.value)).toContain('"id":"title"');
    expect(textOf(out.value)).not.toContain("__nuxt");
  });

  it("leaves the ids of ordinary headings alone", async () => {
    const out = await renderMarkdown("## The rewrite\n\n## 2024 plans\n\n## The rewrite");
    expect([...textOf(out.value).matchAll(/"id":"([^"]+)"/g)].map((m) => m[1])).toEqual(["the-rewrite", "_2024-plans", "the-rewrite-1"]);
  });
});

describe("renderMarkdown keeps the text of unwrapped top-level elements", () => {
  it.each([
    ["an aside", "<aside>Aside text</aside>", ["Aside text"]],
    ["an aside with inline markup", "<aside>Hello <b>big</b> world</aside>", ["Hello ", "big", " world"]],
    ["a figure with a caption", '<figure><img src="/a.png" alt="A"><figcaption>Cap</figcaption></figure>', ["Cap"]],
  ])("keeps %s", async (_name, markdown, texts) => {
    const out = await renderMarkdown(markdown);
    for (const text of texts) expect(plainText(["root", {}, ...out.value])).toContain(text);
    // The text sits in a paragraph, not loose at the top level.
    expect(out.value.every((node) => Array.isArray(node))).toBe(true);
  });

  it("does not wrap whitespace or blocks, so ordinary Markdown keeps its shape", async () => {
    const out = await renderMarkdown("Intro **bold**.\n\n## Head\n\n- one\n\n```ts\nlet a = 1\n```");
    expect(out.value.map((n) => (Array.isArray(n) ? n[0] : n))).toEqual(["p", "h2", "ul", "pre", "style"]);
  });
});

describe("renderMarkdown bounds highlight ranges", () => {
  const F = "```";
  const fence = (info: string, lines = 3) => `${F}${info}\n${Array.from({ length: lines }, (_, i) => `let a${i}`).join("\n")}\n${F}`;
  const highlightsOf = (out: { value: unknown[] }): number[] => {
    const pre = (out.value as unknown[][]).find((n) => n[0] === "pre");
    return ((pre?.[1] as { highlights?: number[] })?.highlights ?? []) as number[];
  };

  it.each([
    ["ts {1-10000000}", [1, 2, 3, 4]],
    ["ts {1-3000000000}", [1, 2, 3, 4]],
    ["ts{1-10000000}", [1, 2, 3, 4]],
    ["ts [file.ts] {1,3-9999999999}", [1, 3, 4]],
  ])("settles quickly for %s and keeps the lines that exist", async (info, expected) => {
    const started = Date.now();
    const out = await renderMarkdown(fence(info));
    expect(Date.now() - started).toBeLessThan(3000);
    expect(highlightsOf(out)).toEqual(expected);
  });

  it("handles reversed, zero, overlapping and very many ranges", async () => {
    expect(highlightsOf(await renderMarkdown(fence("ts {3-1}")))).toEqual([]);
    expect(highlightsOf(await renderMarkdown(fence("ts {0}")))).toEqual([]);
    expect(highlightsOf(await renderMarkdown(fence("ts {1-2,2-3}")))).toEqual([1, 2, 3]);
    const started = Date.now();
    const many = Array.from({ length: 50000 }, () => "1-1000000").join(",");
    expect(highlightsOf(await renderMarkdown(fence(`ts {${many}}`)))).toEqual([1, 2, 3, 4]);
    expect(Date.now() - started).toBeLessThan(3000);
  });

  it("leaves a valid fence as it was, with its filename and meta", async () => {
    const out = await renderMarkdown(fence("ts [app.ts] {1,3}", 5));
    const pre = (out.value as unknown[][]).find((n) => n[0] === "pre");
    expect(pre?.[1]).toMatchObject({ language: "ts", filename: "app.ts", highlights: [1, 3] });
  });
});

describe("renderMarkdown limits the depth of raw HTML too", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  const nested = (depth: number) => "<div>".repeat(depth) + "x" + "</div>".repeat(depth);

  it("renders 50 nested divs", async () => {
    expect(await settle(nested(50))).toBe("ok");
  });

  it.each([101, 1000, 5000])("rejects %i nested divs with a MarkdownError", async (depth) => {
    expect(await settle(nested(depth))).toBeInstanceOf(MarkdownError);
  });
});
