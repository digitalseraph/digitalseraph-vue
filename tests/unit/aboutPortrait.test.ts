import { existsSync, readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { parse } from "yaml";
import { portraitUrl } from "~/utils/portraitUrl";

const PORTRAIT_FILE = "public/images/portrait.webp";

/** Width and height from a WebP file's first chunk (lossy VP8, lossless VP8L or extended VP8X). */
function webpSize(bytes: Buffer): { width: number; height: number } {
  expect(bytes.toString("ascii", 0, 4)).toBe("RIFF");
  expect(bytes.toString("ascii", 8, 12)).toBe("WEBP");
  const chunk = bytes.toString("ascii", 12, 16);
  if (chunk === "VP8X") {
    return { width: 1 + bytes.readUIntLE(24, 3), height: 1 + bytes.readUIntLE(27, 3) };
  }
  if (chunk === "VP8L") {
    const bits = bytes.readUInt32LE(21);
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
  }
  if (chunk === "VP8 ") {
    return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
  }
  throw new Error(`unknown WebP chunk ${chunk}`);
}

// Studio may replace the photo or its alt text, so the real content is checked for shape, not values.
describe("About portrait content", () => {
  const frontmatter = readFileSync("content/about.md", "utf8").split(/^---$/m)[1] ?? "";
  const portrait = (parse(frontmatter) as { portrait?: { src?: string; alt?: string } }).portrait;

  it("points at a file under public/ when a portrait is set", () => {
    if (!portrait) return;
    expect(portrait.src).toMatch(/^\//);
    expect(existsSync(`public${portrait.src}`)).toBe(true);
  });

  it("has alt text when a portrait is set", () => {
    if (!portrait) return;
    expect(portrait.alt?.trim()).toBeTruthy();
  });

  it("the shipped portrait.webp is 800x1000", () => {
    if (!existsSync(PORTRAIT_FILE)) return;
    expect(webpSize(readFileSync(PORTRAIT_FILE))).toEqual({ width: 800, height: 1000 });
  });
});

describe("portraitUrl", () => {
  it("returns the absolute URL", () => {
    expect(portraitUrl({ src: "/images/portrait.webp" })).toBe("https://digitalseraph.com/images/portrait.webp");
  });

  it("falls back to the site image", () => {
    expect(portraitUrl(undefined)).toBe("https://digitalseraph.com/og/site.svg");
    expect(portraitUrl(null)).toBe("https://digitalseraph.com/og/site.svg");
    expect(portraitUrl({ src: "" })).toBe("https://digitalseraph.com/og/site.svg");
  });
});
