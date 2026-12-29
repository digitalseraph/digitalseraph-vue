// @vitest-environment node
import { describe, expect, it } from "vitest";
import { MEDIA_KEY_PATTERN, mediaKey, sniffImageType } from "../../server/utils/media";

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));
const pad = (head: number[], offset = 0) => Uint8Array.from([...new Array(offset).fill(0), ...head, 0, 0, 0, 0]);

const HEADERS = {
  png: pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  jpg: pad([0xff, 0xd8, 0xff, 0xe0]),
  gif: pad(ascii("GIF89a")),
  webp: Uint8Array.from([...ascii("RIFF"), 1, 2, 3, 4, ...ascii("WEBPVP8 ")]),
  avif: Uint8Array.from([0, 0, 0, 0x1c, ...ascii("ftypavif"), 0, 0, 0, 0]),
};

describe("sniffImageType", () => {
  it.each(Object.entries(HEADERS))("sniffs %s", (type, bytes) => {
    expect(sniffImageType(bytes)).toBe(type);
  });

  it("sniffs a GIF87a, an avis and a bare-RIFF non-webp", () => {
    expect(sniffImageType(pad(ascii("GIF87a")))).toBe("gif");
    expect(sniffImageType(Uint8Array.from([0, 0, 0, 0x1c, ...ascii("ftypavis"), 0]))).toBe("avif");
    expect(sniffImageType(Uint8Array.from([...ascii("RIFF"), 1, 2, 3, 4, ...ascii("WAVEfmt ")]))).toBeNull();
  });

  it("rejects svg, html and a png extension on text", () => {
    const text = (s: string) => new TextEncoder().encode(s);
    expect(sniffImageType(text('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(sniffImageType(text("<!doctype html><script>alert(1)</script>"))).toBeNull();
    expect(sniffImageType(text("not really a png.png"))).toBeNull();
  });

  it("rejects an empty file", () => {
    expect(sniffImageType(new Uint8Array())).toBeNull();
  });
});

describe("mediaKey", () => {
  it("is stable and matches MEDIA_KEY_PATTERN", async () => {
    const key = await mediaKey(HEADERS.png, "png");
    expect(key).toMatch(MEDIA_KEY_PATTERN);
    expect(await mediaKey(HEADERS.png.slice(), "png")).toBe(key);
    expect(await mediaKey(HEADERS.jpg, "jpg")).not.toBe(key);
  });
});
