// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import theme from "../../app/assets/shiki/digitalseraph-dark.json";
import { MarkdownError, renderMarkdown } from "../../server/utils/markdown";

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

  it.each([
    ["a component with a broken YAML block", "::note\n---\na: *nope\n---\n::"],
    ["5000 nested quotes", ">".repeat(5000) + " deep"],
  ])("throws a MarkdownError for %s, logging the error but not the body", async (_name, markdown) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(renderMarkdown(markdown)).rejects.toBeInstanceOf(MarkdownError);
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain("deep");
  });
});

const BANNED = ["script", "style", "link", "meta", "base", "iframe", "frame", "frameset", "object", "embed", "form"];
const VOID = ["link", "meta", "base", "embed"];

describe("renderMarkdown drops raw HTML that takes over a page", () => {
  it.each(BANNED)("drops <%s>", async (tag) => {
    const out = await render(`<${tag} data-x="1" src="https://evil.example">inner-text</${tag}>\n\nAfter`);
    expect(out).not.toContain(`["${tag}"`);
    expect(out).toContain("After");
    if (!VOID.includes(tag)) expect(out).not.toContain("inner-text");
  });

  it.each(["SCRIPT", "IFrame", "Meta", "STYLE"])("drops <%s> whatever the case", async (tag) => {
    const out = await render(`<${tag} http-equiv="refresh" content="0;url=https://evil.example">x</${tag}>\n\nAfter`);
    // MDC kebab-cases a Pascal case tag (`IFrame` becomes `i-frame`), so allow a hyphen between letters.
    expect(out).not.toMatch(new RegExp(`\\["${[...tag].join("-?")}"`, "i"));
    expect(out).not.toContain("evil.example");
  });

  it.each([
    ["an HTML attribute", '<div style="position:fixed;inset:0">covered</div>'],
    ["an upper case attribute", '<div STYLE="position:fixed;inset:0">covered</div>'],
    ["an MDC attribute", '[covered]{style="position:fixed;inset:0"}'],
    ["a bound MDC attribute", "[covered]{:style=\"{ position: 'fixed' }\"}"],
    ["a component attribute", '::note{style="position:fixed;inset:0"}\ncovered\n::'],
    ["an inline component attribute", ':badge[covered]{style="position:fixed;inset:0"}'],
  ])("drops the style of %s", async (_name, markdown) => {
    const out = await render(markdown);
    expect(out).toContain("covered");
    expect(out).not.toMatch(/style|position/i);
  });

  it("drops nested elements and styles, inside svg and inside components", async () => {
    const svg = await render('<svg><g><style>*{display:none}</style><rect style="fill:red" width="1"/></g></svg>');
    expect(svg).toContain('"rect"');
    expect(svg).not.toMatch(/style|display/i);
    const inComponent = await render('::note\n<iframe src="https://evil.example"></iframe>\n\n<p style="color:red">kept</p>\n::');
    expect(inComponent).toContain("kept");
    expect(inComponent).not.toMatch(/iframe|evil\.example|style/i);
  });

  it("keeps the highlighter's own inline styles on code fences", async () => {
    const out = await render("```ts\nconst a: number = 1;\n```");
    expect(out).toContain("--shiki-default");
  });

  it("keeps ordinary raw HTML", async () => {
    const out = await render(
      "<kbd>K</kbd> <sup>2</sup> a<br>b\n\n<details><summary>More</summary>hidden</details>\n\n<table><tr><td>cell</td></tr></table>",
    );
    for (const tag of ["kbd", "sup", "br", "details", "summary", "table", "td"]) expect(out).toContain(`["${tag}"`);
    expect(out).toContain("cell");
  });
});
