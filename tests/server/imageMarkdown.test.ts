import { describe, expect, it } from "vitest";
import { altText, imageMarkdown, uploadPlaceholder } from "../../app/utils/admin/imageInsert";
import { renderMarkdown } from "../../server/utils/markdown";

type Node = string | [tag: string, attrs: Record<string, unknown>, ...children: Node[]];

// The names go through the site's own renderer, since that is what must not be broken by them.
const NAMES = [
  "plain.png",
  "IMG_2031 (1).png",
  "_draft_ *final* ~~old~~.png",
  "a [b] ](x) c.png",
  "back\\slash\\.png",
  "tick`tock.png",
  "<b>bold<!-- .png",
  "R&amp;D &lt;.png",
  "Screenshot 2026-12-28 at 10:11:12.png",
  "a :icon{name=x} {{ $doc }} {.red}.png",
  "::card.png",
  "https://example.com www.example.com me@example.com.png",
  "line\nbreak\r\n\r\n# title.png",
  "![x](y).png",
  "$math$ ^sup^.png",
];

const images = (nodes: Node[]): Record<string, unknown>[] =>
  nodes.flatMap((node) => (typeof node === "string" ? [] : [...(node[0] === "img" ? [node[1]] : []), ...images(node.slice(2) as Node[])]));

describe("an image named after any file", () => {
  it.each(NAMES)("%j renders as one image with its name", async (name) => {
    // The backtick after it would close a code span that the name opened.
    const body = await renderMarkdown(`Before ${imageMarkdown(altText(name), "/media/a.png")} after \` end`);
    const nodes = body.value as Node[];
    expect(images(nodes)).toEqual([expect.objectContaining({ src: "/media/a.png", alt: altText(name) })]);
    expect(nodes).toEqual([["p", {}, "Before ", ["img", expect.anything()], " after ` end"]]);
  });

  it.each(NAMES)("%j renders as one placeholder", async (name) => {
    const body = await renderMarkdown(uploadPlaceholder(name, "a1"));
    expect(images(body.value as Node[])).toHaveLength(1);
  });
});
