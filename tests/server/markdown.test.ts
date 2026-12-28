// @vitest-environment node
import { describe, expect, it } from "vitest";
import theme from "../../app/assets/shiki/digitalseraph-dark.json";
import { renderMarkdown } from "../../server/utils/markdown";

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
