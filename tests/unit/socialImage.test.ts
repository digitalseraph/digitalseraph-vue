import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { socialImage } from "~/utils/socialImage";

describe("socialImage", () => {
  it.each([
    ["/og/jump.svg", "/og/jump.png"],
    ["/media/0123abcd.png", "/media/0123abcd.png"],
    ["/media/0123abcd.jpg", "/media/0123abcd.jpg"],
    ["/media/0123abcd.webp", "/media/0123abcd.webp"],
  ])("%s is shared as %s", (cover, shared) => {
    expect(socialImage(cover)).toBe(`https://digitalseraph.com${shared}`);
  });

  // Link previews show no SVG and hardly any AVIF.
  it.each([undefined, null, "", "/images/drawing.svg", "/media/0123abcd.avif"])("%s is shared as the site's picture", (cover) => {
    expect(socialImage(cover)).toBe("https://digitalseraph.com/og/site.png");
  });
});

describe("public/og", () => {
  const drawings = readdirSync("public/og").filter((file) => file.endsWith(".svg"));

  it.each(drawings)("%s has a PNG of 1200 x 630 (pnpm og:render)", (file) => {
    const png = readFileSync(`public/og/${file.replace(".svg", ".png")}`);
    expect(png.subarray(1, 4).toString()).toBe("PNG");
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
    expect(png.length).toBeLessThan(150_000);
  });

  it("the site's picture names no job, which would go out of date", () => {
    expect(readFileSync("public/og/site.svg", "utf8")).not.toMatch(/Cox|Senior/);
  });
});
