import { describe, expect, it } from "vitest";
import { withoutAvifMetadata } from "~/utils/admin/imageMetadata/avif";
import { exifOrientation } from "~/utils/admin/imageMetadata/exif";
import { withoutGifMetadata } from "~/utils/admin/imageMetadata/gif";
import { withoutPngMetadata } from "~/utils/admin/imageMetadata/png";
import { ImageRefusal } from "~/utils/admin/imageMetadata/refusal";
import { withoutWebpMetadata } from "~/utils/admin/imageMetadata/webp";
import { ascii, bigEndian, exifWithOrientation, imageFile, join, latin1, littleEndian } from "./imageFixtures";

type Clean = (bytes: Uint8Array<ArrayBuffer>) => Uint8Array;

/** Why the file was refused, or null when it was accepted. */
function refusal(clean: Clean, bytes: Uint8Array): string | null {
  try {
    clean(Uint8Array.from(bytes));
    return null;
  } catch (error) {
    if (error instanceof ImageRefusal) return error.reason;
    throw error;
  }
}

const pngChunk = (type: string, data: Uint8Array | number[] = []) => join(bigEndian(data.length), ascii(type), data, [0, 0, 0, 0]);
function pngChunks(bytes: Uint8Array) {
  const chunks: { type: string; data: string }[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  for (let at = 8; at < bytes.length; at += 12 + view.getUint32(at)) {
    chunks.push({ type: latin1(bytes.subarray(at + 4, at + 8)), data: latin1(bytes.subarray(at + 8, at + 8 + view.getUint32(at))) });
  }
  return chunks;
}
const webpChunk = (type: string, data: Uint8Array | number[]) => join(ascii(type), littleEndian(data.length), data, data.length % 2 ? [0] : []);
const webp = (...chunks: Uint8Array[]) => {
  const body = join(ascii("WEBP"), ...chunks);
  return join(ascii("RIFF"), littleEndian(body.length), body);
};
function webpChunks(bytes: Uint8Array, start = 12, end = bytes.length) {
  const chunks: { type: string; data: Uint8Array }[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset);
  for (let at = start; at < end; ) {
    const size = view.getUint32(at + 4, true);
    chunks.push({ type: latin1(bytes.subarray(at, at + 4)), data: bytes.subarray(at + 8, at + 8 + size) });
    at += 8 + size + (size % 2);
  }
  return chunks;
}
const box = (type: string, ...content: (Uint8Array | number[])[]) => {
  const body = join(...content);
  return join(bigEndian(body.length + 8), ascii(type), body);
};

const FORMATS = [
  ["photo.png", withoutPngMetadata],
  ["animated.png", withoutPngMetadata],
  ["photo.webp", withoutWebpMetadata],
  ["animated.webp", withoutWebpMetadata],
  ["animated.gif", withoutGifMetadata],
  ["clean.avif", withoutAvifMetadata],
] as const;

describe.each(FORMATS)("%s", (name, clean) => {
  const original = imageFile(name);

  it("comes out without a trace of the hidden data", () => {
    expect(latin1(clean(original))).not.toMatch(/PLANTED|Exif|eXIf|EXIF|xmp|tIME/);
  });

  it("stays as it is when there is nothing to remove", () => {
    const once = clean(original);
    expect(clean(Uint8Array.from(once))).toEqual(once);
  });

  it("is refused when it is cut off anywhere", () => {
    for (let length = 0; length < original.length; length += 1) {
      expect(refusal(clean, original.subarray(0, length)), `${length} bytes`).not.toBeNull();
    }
  });

  it("never ends in a crash or lets hidden data through when a byte is wrong", () => {
    for (let at = 0; at < original.length; at += 1) {
      for (const value of [0, 1, 0x7f, 0x80, 0xff]) {
        const broken = Uint8Array.from(original);
        broken[at] = value;
        if (refusal(clean, broken) === null) expect(latin1(clean(broken)), `byte ${at} as ${value}`).not.toContain("PLANTED");
      }
    }
  });
});

describe("PNG", () => {
  const photo = imageFile("photo.png");

  it("keeps the picture, its colours and its transparency, byte for byte", () => {
    const kept = ["IHDR", "cHRM", "PLTE", "tRNS", "IDAT", "IEND"];
    const clean = pngChunks(withoutPngMetadata(photo));
    expect(clean.map(({ type }) => type)).toEqual(kept);
    expect(clean).toEqual(pngChunks(photo).filter(({ type }) => kept.includes(type)));
  });

  it("keeps every frame of an animation", () => {
    const frames = (bytes: Uint8Array) => pngChunks(bytes).filter(({ type }) => /^(acTL|fcTL|fdAT|IDAT)$/.test(type));
    const animated = imageFile("animated.png");
    expect(frames(withoutPngMetadata(animated))).toEqual(frames(animated));
    expect(frames(animated)).toHaveLength(9);
  });

  it("drops unknown chunks and anything after the end", () => {
    const end = photo.length - 12;
    const extra = join(photo.subarray(0, end), pngChunk("prVt", ascii("PLANTED")), photo.subarray(end), ascii("PLANTED"));
    expect(withoutPngMetadata(extra)).toEqual(withoutPngMetadata(photo));
  });

  it.each([
    ["a needed chunk nobody knows", join(photo.subarray(0, 33), pngChunk("ABCD"), photo.subarray(33))],
    ["no picture", join(photo.subarray(0, 33), pngChunk("IEND"))],
    ["another first chunk", join(photo.subarray(0, 8), pngChunk("gAMA", [0, 0, 0, 1]), photo.subarray(8))],
    ["an end with content", join(photo.subarray(0, photo.length - 12), pngChunk("IEND", ascii("PLANTED")))],
  ])("refuses a file with %s", (_, bytes) => {
    expect(refusal(withoutPngMetadata, bytes)).toBe("damaged");
  });

  it("refuses a turned picture, wherever the orientation is", () => {
    expect(refusal(withoutPngMetadata, imageFile("turned.png"))).toBe("turned");
    const last = join(photo.subarray(0, photo.length - 12), pngChunk("eXIf", exifWithOrientation(3)), photo.subarray(photo.length - 12));
    expect(refusal(withoutPngMetadata, last)).toBe("turned");
  });
});

describe("WebP", () => {
  it.each(["photo.webp", "animated.webp"] as const)("%s keeps its picture, and its header matches what is left", (name) => {
    const original = imageFile(name);
    const clean = withoutWebpMetadata(original);
    const [header, ...rest] = webpChunks(clean);
    const [oldHeader, ...oldRest] = webpChunks(original);
    expect(rest).toEqual(oldRest.filter(({ type }) => type !== "EXIF" && type !== "XMP "));
    expect(header!.data[0]).toBe(oldHeader!.data[0]! & ~0x0c);
    expect(header!.data.subarray(1)).toEqual(oldHeader!.data.subarray(1));
    expect(new DataView(clean.buffer).getUint32(4, true)).toBe(clean.length - 8);
  });

  it("drops unknown chunks, also inside a frame, padding and anything after the end", () => {
    const image = webpChunk("VP8L", [0x2f, 1, 2]);
    const paddedWithText = Uint8Array.from(image);
    paddedWithText[image.length - 1] = 80;
    const header = webpChunk("VP8X", [0xff, 9, 9, 9, 0, 0, 0, 0, 0, 0, ...ascii("PLANTED!")]);
    const frame = [...Array(16).keys()];
    const planted = webpChunk("note", ascii("PLANTED"));
    const file = join(webp(header, planted, webpChunk("ANMF", join(frame, paddedWithText, planted))), ascii("PLANTED"));
    const expected = webp(webpChunk("VP8X", [0x32, 0, 0, 0, 0, 0, 0, 0, 0, 0]), webpChunk("ANMF", join(frame, image)));
    expect(withoutWebpMetadata(file)).toEqual(expected);
  });

  it.each([
    ["no picture", webp(webpChunk("VP8X", Array(10).fill(0)))],
    ["a short header", webp(webpChunk("VP8X", [0]), webpChunk("VP8L", [1, 2]))],
    ["a frame without a picture", webp(webpChunk("VP8X", Array(10).fill(0)), webpChunk("ANMF", Array(16).fill(0)))],
    ["a frame that is too short", webp(webpChunk("VP8X", Array(10).fill(0)), webpChunk("ANMF", [1]))],
    ["a chunk longer than the file", webp(join(ascii("VP8L"), littleEndian(0xffffffff), [1, 2]))],
    ["nothing", webp()],
  ])("refuses a file with %s", (_, bytes) => {
    expect(refusal(withoutWebpMetadata, bytes)).toBe("damaged");
  });

  it("refuses a turned picture, also with the prefix some programs add", () => {
    expect(refusal(withoutWebpMetadata, imageFile("turned.webp"))).toBe("turned");
    const exif = (value: number) => webp(webpChunk("VP8L", [1, 2]), webpChunk("EXIF", [...ascii("Exif\0\0"), ...exifWithOrientation(value)]));
    expect(refusal(withoutWebpMetadata, exif(8))).toBe("turned");
    expect(refusal(withoutWebpMetadata, exif(1))).toBeNull();
  });
});

describe("exifOrientation", () => {
  it.each(["II", "MM"] as const)("reads it in byte order %s", (order) => {
    expect(exifOrientation(join(exifWithOrientation(6, order)))).toBe(6);
  });

  it("is normal without the entry, and for a value that means nothing", () => {
    expect(exifOrientation(join(ascii("II"), [42, 0], littleEndian(8), [0, 0]))).toBe(1);
    expect(exifOrientation(join(exifWithOrientation(0)))).toBe(1);
    expect(exifOrientation(join(exifWithOrientation(9)))).toBe(1);
  });

  it("refuses data it cannot read, because the picture could turn", () => {
    const exif = join(exifWithOrientation(6));
    for (let length = 0; length < 20; length += 1) expect(() => exifOrientation(exif.subarray(0, length))).toThrow(ImageRefusal);
    expect(() => exifOrientation(join(ascii("II"), [42, 0], littleEndian(0xffffffff)))).toThrow(ImageRefusal);
    expect(() => exifOrientation(join(ascii("Hello world")))).toThrow(ImageRefusal);
  });
});

describe("GIF", () => {
  const gif = imageFile("animated.gif");
  const beforeEnd = (...extra: number[]) => join(gif.subarray(0, gif.length - 1), extra, gif.subarray(gif.length - 1));
  const application = (id: string, ...data: number[]) => [0x21, 0xff, 11, ...ascii(id), data.length, ...data, 0];

  it("goes up unchanged when it holds only its frames and the loop", () => {
    expect(withoutGifMetadata(gif)).toBe(gif);
  });

  it("may hold a colour profile and an empty comment", () => {
    expect(refusal(withoutGifMetadata, beforeEnd(...application("ICCRGBG1012", 1, 2), 0x21, 0xfe, 0, 0x21, 0xfe, 2, 32, 0, 0))).toBeNull();
  });

  it.each([
    ["a comment", imageFile("commented.gif")],
    ["XMP", imageFile("xmp.gif")],
    ["data of a program", beforeEnd(...application("MGKIPTC0000", 1, 2))],
    ["text that no browser shows", beforeEnd(0x21, 0x01, 1, 65, 0)],
    ["text behind the name of the loop", beforeEnd(0x21, 0xff, 18, ...ascii("NETSCAPE2.0PLANTED"), 0)],
    ["an unknown extension", beforeEnd(0x21, 0x42, 1, 65, 0)],
    ["something after the end", join(gif, ascii("PLANTED"))],
  ])("is refused with %s", (_, bytes) => {
    expect(refusal(withoutGifMetadata, bytes)).toBe("hidden");
  });

  it("is refused without a frame, and with a block that does not exist", () => {
    expect(refusal(withoutGifMetadata, join(ascii("GIF89a"), [1, 0, 1, 0, 0, 0, 0, 0x3b]))).toBe("damaged");
    expect(refusal(withoutGifMetadata, beforeEnd(0x99))).toBe("damaged");
    expect(refusal(withoutGifMetadata, join(gif.subarray(0, gif.length - 1), [0x21, 0xfe, 5, 65]))).toBe("damaged");
  });

  it("may end in empty bytes", () => {
    expect(refusal(withoutGifMetadata, join(gif, [0, 0]))).toBeNull();
  });
});

describe("AVIF", () => {
  const avif = imageFile("clean.avif");
  const ftyp = box("ftyp", ascii("avif"), [0, 0, 0, 0]);
  const picture = box("mdat", [1]);
  const full = [0, 0, 0, 0];
  const item = (type: string) => box("infe", [2, 0, 0, 0], [0, 1, 0, 0], ascii(type), [0]);
  const items = (...entries: Uint8Array[]) => box("iinf", full, [0, entries.length], ...entries);
  const file = (...boxes: Uint8Array[]) => join(ftyp, box("meta", full, items(item("av01"))), picture, ...boxes);

  it("goes up unchanged when it holds only the picture", () => {
    expect(withoutAvifMetadata(avif)).toBe(avif);
    expect(refusal(withoutAvifMetadata, file())).toBeNull();
  });

  it.each([
    ["Exif written by a program", imageFile("hidden.avif")],
    ["Exif", join(ftyp, picture, box("meta", full, items(item("av01"), item("Exif"))))],
    ["XMP", join(ftyp, picture, box("meta", full, items(item("av01"), item("mime"))))],
    ["an XML box", join(ftyp, picture, box("meta", full, items(item("av01")), box("xml ", full)))],
    ["a description", join(ftyp, picture, box("meta", full, items(item("av01")), box("iprp", box("ipco", box("udes", full)))))],
    ["data of another program", file(box("uuid", Array(16).fill(1)))],
    ["an unknown box", file(box("note", [1]))],
    ["user data of a film", file(box("moov", box("udta", [1])))],
    ["Exif of a track", file(box("moov", box("trak", box("meta", full, items(item("Exif"))))))],
    ["text in free space", file(box("free", ascii("PLANTED")))],
    ["Exif that no list names", file(box("mdat", ascii("..Exif\0\0MM")))],
    ["XMP that no list names", file(box("mdat", ascii("<x:xmpmeta>")))],
  ])("is refused with %s", (_, bytes) => {
    expect(refusal(withoutAvifMetadata, bytes)).toBe("hidden");
  });

  it("reads long item numbers, long boxes and a last box without a length", () => {
    const long = box("infe", [3, 0, 0, 0], [0, 0, 0, 1, 0, 0], ascii("Exif"), [0]);
    expect(refusal(withoutAvifMetadata, join(ftyp, picture, box("meta", full, box("iinf", [1, 0, 0, 0], [0, 0, 0, 1], long))))).toBe("hidden");
    const wide = join(bigEndian(1), ascii("mdat"), bigEndian(0), bigEndian(18), [1, 2]);
    expect(refusal(withoutAvifMetadata, file(wide))).toBeNull();
    expect(refusal(withoutAvifMetadata, file(join(bigEndian(0), ascii("mdat"), [1, 2])))).toBeNull();
  });

  it.each([
    ["no list of what is in it", join(ftyp, picture)],
    ["no picture data", join(ftyp, box("meta", full, items(item("av01"))))],
    ["another first box", join(box("free", [0]), file())],
    ["a box shorter than its own header", file(join(bigEndian(4), ascii("mdat")))],
    ["a box longer than the file", file(join(bigEndian(1), ascii("mdat"), bigEndian(0xffffffff), bigEndian(0xffffffff)))],
    ["an old list that does not name the types", join(ftyp, picture, box("meta", full, items(box("infe", full, [0, 1, 0, 0]))))],
    ["fewer entries than it says", join(ftyp, picture, box("meta", full, box("iinf", full, [0, 2], item("av01"))))],
  ])("is refused with %s", (_, bytes) => {
    expect(refusal(withoutAvifMetadata, bytes)).toBe("damaged");
  });
});
