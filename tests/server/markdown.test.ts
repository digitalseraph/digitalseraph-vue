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

  it("renders Markdown between typed tags", async () => {
    expect((await renderMarkdown("<b>**x**</b>")).value).toEqual([["p", {}, "<b>", ["strong", {}, "x"], "</b>"]]);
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

  it("renders the :href body that threw inside the compile callback", async () => {
    expect(await settle('<a :href=\'{"toString":1,"valueOf":1}\'>x</a>')).toBe("ok");
  });

  it.each([101, 5000])("renders %i nested HTML tags, which are only text", async (depth) => {
    for (const tag of ["div", "b"]) {
      const body = `<${tag}>`.repeat(depth) + "x" + `</${tag}>`.repeat(depth);
      expect(plainText(["root", {}, ...(await renderMarkdown(body)).value])).toBe(body);
    }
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
const textOf = (value: unknown): string => JSON.stringify(value);
/** The text nodes of a body, in order. */
const plainText = (node: unknown): string =>
  typeof node === "string" ? node : Array.isArray(node) ? node.slice(2).map(plainText).join("") : "";

/** Checks that a body is plain paragraphs whose text is exactly what was typed. */
async function expectLiteral(markdown: string, typed = markdown): Promise<void> {
  const { value } = await renderMarkdown(markdown);
  const { tags, props } = inventory(value);
  expect(tags.filter((t) => t !== "p")).toEqual([]);
  expect(props).toEqual([]);
  // Text loose at the top level would be dropped by the parser.
  expect(value.every((node) => Array.isArray(node))).toBe(true);
  expect(plainText(["root", {}, ...value])).toBe(typed);
}

describe("renderMarkdown shows raw HTML as typed", () => {
  it.each(["i_frame", "sty_le", "li_nk", "me_ta", "fr_ame", "frame_set", "ob_ject", "em_bed", "fo_rm"])(
    "shows <%s>, which MDCRenderer would turn into a real element, as text",
    (tag) => expectLiteral(`<div><${tag} src="/x" action="/evil">inner</${tag}></div>`),
  );

  it.each(["script", "style", "link", "meta", "base", "iframe", "frame", "frameset", "object", "embed", "form", "SCRIPT", "IFrame"])(
    "shows <%s> and its contents as text, in a block and in a sentence",
    async (tag) => {
      const html = `<${tag} src="https://evil.example">inner-text</${tag}>`;
      await expectLiteral(`${html}\n\nAfter`, `${html}After`);
      await expectLiteral(`Before ${html} after`);
    },
  );

  it.each([
    ["the Nuxt payload id", '<div id="__NUXT_DATA__">junk</div>'],
    ["an img name that shadows document.getElementById", '<img name="getElementById" src="/favicon.svg">'],
    ["an anchor name", '<a name="teleports" href="#x">x</a>'],
    ["ids on a table", '<table><tr><th id="h1">h</th><td headers="h1" id="__nuxt">c</td></tr></table>'],
    ["aria references", '<p id="p1" aria-labelledby="__nuxt" aria-describedby="teleports">t</p>'],
    ["a label for", '<label for="x">l</label><input id="x" name="y" type="checkbox">'],
    ["typed footnote ids", '<div id="user-content-fn-1">x</div><span id="user-content-fnref-1">y</span>'],
    ["form controls", "<div><form><label>Name</label><textarea>stray</textarea><select><option>pick</option></select></form></div>"],
    ["v-bind with a style key", `<div v-bind='{"style":"position:fixed;inset:0"}'>x</div>`],
    ["v-bind with a Style key", `<div v-bind='{"Style":"position:fixed;inset:0"}'>x</div>`],
    ["v-model:style", `<div v-model:style="position:fixed;inset:0">x</div>`],
    ["a style attribute", `<div style="position:fixed;inset:0">x</div>`],
    ["an upper case STYLE", `<div STYLE="position:fixed;inset:0">x</div>`],
    ["a class", `<div class="fixed inset-0">x</div>`],
    ["a bound :style", `<div :style="{position:'fixed'}">x</div>`],
    ["an @click", `<div @click="alert(1)">x</div>`],
    ["an onclick", `<div onclick="alert(1)">x</div>`],
    ["an svg with a style and an animation", '<svg style="position:fixed"><style>*{display:none}</style><animate attributeName="x" values="javascript:alert(1)"/></svg>'],
    ["an aside", "<aside>Text</aside>"],
    ["a figure", '<figure><img src="/a.png" alt="A"><figcaption>Cap</figcaption></figure>'],
    ["inline tags", "Press <kbd>K</kbd> or <sup>2</sup> a<br>b"],
    ["a table", "<table><tr><td>cell</td></tr></table>"],
    ["a comment in a sentence", "a <!-- note --> b"],
    ["a comment block", "<!-- more -->"],
    ["a comment over several lines", "<!--\none\n\ntwo\n-->"],
    ["an unclosed block tag", "<div>\n**not bold in an HTML block**"],
    ["an unclosed inline tag", "one <b>two"],
    ["a closing tag alone", "</div>"],
    ["a processing instruction", "<?php echo 1 ?>"],
    ["a doctype", "<!DOCTYPE html>"],
    ["CDATA", "<![CDATA[ x ]]>"],
  ])("shows %s as text", (_name, markdown) => expectLiteral(markdown));

  it("shows a block tag inside a quote, a list item and a footnote", async () => {
    const { value } = await renderMarkdown("> <div>q</div>\n\n- <div>l</div>\n\nx[^1]\n\n[^1]: <div>f</div>");
    expect(inventory(value).tags).not.toContain("div");
    for (const text of ["<div>q</div>", "<div>l</div>", "<div>f</div>"]) expect(plainText(["root", {}, ...value])).toContain(text);
  });

  it("puts Markdown between block tags in blocks of its own, never inside a paragraph", async () => {
    const { value } = await renderMarkdown("<del>\n\nPara\n\n- item\n\n</del>");
    expect(value).toEqual([["p", {}, "<del>"], ["p", {}, "Para"], ["ul", {}, ["li", {}, "item"]], ["p", {}, "</del>"]]);
  });

  it("shows inline tags in a heading, a link, emphasis and a table cell", async () => {
    const { value } = await renderMarkdown("## A <i>b</i>\n\n[c <i>d</i>](/x) *e <i>f</i>* ~~g <i>h</i>~~\n\n| <i>t</i> |\n|---|");
    expect(inventory(value).tags).not.toContain("i");
    for (const text of ["A <i>b</i>", "c <i>d</i>", "e <i>f</i>", "g <i>h</i>", "<i>t</i>"]) expect(plainText(["root", {}, ...value])).toContain(text);
  });
});

describe("renderMarkdown allows only safe output", () => {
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

  it("drops javascript: and data: links and keeps safe ones", async () => {
    const out = textOf((await renderMarkdown('[a](javascript:alert(1)) [b](data:text/html,x) [c](https://example.com) [d](/work/01-jump) [e](#top) [f](mailto:a@b.co)')).value);
    expect(out).not.toMatch(/javascript:|data:text/);
    for (const href of ["https://example.com", "/work/01-jump", "#top", "mailto:a@b.co"]) expect(out).toContain(href);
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

describe("renderMarkdown ids", () => {
  const idsOf = (json: string) => [...json.matchAll(/"id":"([^"]+)"/g)].map((m) => m[1]);
  const hashesOf = (json: string) => [...json.matchAll(/"href":"#([^"]+)"/g)].map((m) => m[1]);

  // The label is typed as is; the id is its percent-encoded form.
  it.each(["1", "note:1", "smith(2020)", "a/b", "it's", "caf\u00e9", "a&b", "a%b", "<i>", "__proto__"])(
    "links the references and the note both ways for the footnote [^%s]",
    async (label) => {
      const json = textOf((await renderMarkdown(`Note[^${label}] and again[^${label}].\n\n[^${label}]: The note.`)).value);
      const safe = encodeURI(label);
      const ids = idsOf(json);
      expect(ids).toEqual([`user-content-fnref-${safe}`, `user-content-fnref-${safe}-2`, "footnote-label", `user-content-fn-${safe}`]);
      expect(hashesOf(json)).toEqual([ids[3], ids[3], ids[0], ids[1]]);
    },
  );

  it.each(["teleports", "__nuxt", "main"])("does not let the heading %s take the id a page element has", async (text) => {
    const out = await renderMarkdown(`## ${text}\n\n### ${text}`);
    const ids = idsOf(textOf(out.value));
    expect(ids).toHaveLength(2);
    expect(ids).not.toContain(text);
    expect((out.toc?.links as { id: string }[]).map((l) => l.id).every((id) => ids.includes(id))).toBe(true);
  });

  it("leaves the ids of ordinary headings alone", async () => {
    const out = await renderMarkdown("## The rewrite\n\n## 2024 plans\n\n## The rewrite");
    expect(idsOf(textOf(out.value))).toEqual(["the-rewrite", "_2024-plans", "the-rewrite-1"]);
  });
});

describe("renderMarkdown bounds highlight ranges", () => {
  const F = "```";
  const fence = (info: string, lines = 3) => `${F}${info}\n${Array.from({ length: lines }, (_, i) => `let a${i}`).join("\n")}\n${F}`;
  type Pre = { highlights?: number[]; filename?: string };
  const preOf = async (info: string, lines?: number): Promise<Pre> =>
    ((await renderMarkdown(fence(info, lines))).value as unknown[][]).find((n) => n[0] === "pre")?.[1] as Pre;

  // Small numbers on purpose: they show the range is bounded without running out of memory when it is not.
  it.each([
    ["ts{1- 5000}", [1, 2, 3]],
    ["ts{1-2, 2-5000}", [1, 2, 3]],
    ["{ 1-5000}", [1, 2, 3]],
    ["ts{1, 3-5000}", [1, 3]],
    ["ts{1 -5000}", [1, 2, 3]],
    ["ts {1-0x1388}", [1, 2, 3]],
    ["ts {1-5e3}", [1, 2, 3]],
    ["ts {-5000}", [1, 2, 3]],
    ["ts {x-5000}", [1, 2, 3]],
    ["ts {1&#10;-5000}", [1, 2, 3]],
    ["ts {5000-9000}", undefined],
  ])("bounds %s on a 2-line fence", async (info, expected) => {
    expect((await preOf(info, 2)).highlights).toEqual(expected);
  });

  it("bounds the total of ranges that each fit the fence", async () => {
    const { highlights } = await preOf(`ts {${Array.from({ length: 200 }, () => "1-100").join(",")}}`, 100);
    expect(highlights).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
  });

  it.each([
    ["ts{1, 3}", [1, 3]],
    ["ts {3,1}", [3, 1]],
    ["ts {1-2,2-3}", [1, 2, 2, 3]],
    ["ts {3-1}", undefined],
  ])("leaves %s, which fits the fence, as typed", async (info, expected) => {
    expect((await preOf(info)).highlights).toEqual(expected);
  });

  it.each(["{slug}.ts", "{2024}.ts", "[id].vue"])("keeps the filename %s", async (filename) => {
    expect((await preOf(`ts [${filename}]`)).filename).toBe(filename);
  });

  it.each([
    ["ts {1-10000000}", [1, 2, 3, 4]],
    ["ts {1-3000000000}", [1, 2, 3, 4]],
    ["ts{1-10000000}", [1, 2, 3, 4]],
    ["ts [file.ts] {1,3-9999999999}", [1, 3, 4]],
    ["ts{1- 3000000000}", [1, 2, 3, 4]],
    ["ts{1-2, 4-20000000}", [1, 2, 4]],
    ["{ 1-20000000}", [1, 2, 3, 4]],
    ["ts{1, 3-300000000}", [1, 3, 4]],
    ["ts{1 -300000000}", [1, 2, 3, 4]],
    ["ts {1-Infinity}", [1, 2, 3, 4]],
    // Its size is not a number, which must not hide the range after it.
    ["ts {Infinity,1-1e10}", [1, 2, 3, 4]],
  ])("settles quickly for %s and keeps the lines that exist", async (info, expected) => {
    const started = Date.now();
    const { highlights } = await preOf(info);
    expect(Date.now() - started).toBeLessThan(3000);
    expect(highlights).toEqual(expected);
  });

  it("handles reversed, zero and very many ranges", async () => {
    expect((await preOf("ts {3-1}")).highlights).toBeUndefined();
    // Line 0 does not exist, so this marks nothing.
    expect((await preOf("ts {0}")).highlights).toEqual([0]);
    const started = Date.now();
    const many = Array.from({ length: 50000 }, () => "1-1000000").join(",");
    expect((await preOf(`ts {${many}}`)).highlights).toEqual([1, 2, 3, 4]);
    expect(Date.now() - started).toBeLessThan(3000);
  });

  it("leaves a valid fence as it was, with its filename and meta", async () => {
    expect(await preOf("ts [app.ts] {1,3}", 5)).toMatchObject({ language: "ts", filename: "app.ts", highlights: [1, 3] });
  });
});
