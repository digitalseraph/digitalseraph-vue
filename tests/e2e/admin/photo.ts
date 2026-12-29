import type { Page } from "@playwright/test";

const SHORT = 3;
const LONG = 4;
const RATIONAL = 5;
const ASCII = 2;

/** One 12-byte entry of an EXIF directory. */
function entry(tag: number, type: number, count: number, value: number | string): Buffer {
  const bytes = Buffer.alloc(12);
  bytes.writeUInt16LE(tag, 0);
  bytes.writeUInt16LE(type, 2);
  bytes.writeUInt32LE(count, 4);
  if (typeof value === "string") bytes.write(value, 8, "latin1");
  else bytes.writeUInt32LE(value, 8);
  return bytes;
}

function directory(entries: Buffer[]): Buffer {
  const count = Buffer.alloc(2);
  count.writeUInt16LE(entries.length);
  return Buffer.concat([count, ...entries, Buffer.alloc(4)]);
}

/** Degrees, minutes and seconds as the three fractions EXIF stores. */
function position(degrees: number, minutes: number, seconds: number): Buffer {
  const bytes = Buffer.alloc(24);
  [degrees, 1, minutes, 1, seconds * 100, 100].forEach((n, i) => bytes.writeUInt32LE(n, i * 4));
  return bytes;
}

/** An EXIF block with a GPS position and orientation 6: the camera was held upright, so turn the picture clockwise. */
function exifSegment(): Buffer {
  const header = Buffer.from([0x49, 0x49, 0x2a, 0x00, 8, 0, 0, 0]);
  const gpsAt = header.length + 2 + 2 * 12 + 4;
  const latitudeAt = gpsAt + 2 + 4 * 12 + 4;
  const tiff = Buffer.concat([
    header,
    directory([entry(0x0112, SHORT, 1, 6), entry(0x8825, LONG, 1, gpsAt)]),
    directory([
      entry(1, ASCII, 2, "N"),
      entry(2, RATIONAL, 3, latitudeAt),
      entry(3, ASCII, 2, "W"),
      entry(4, RATIONAL, 3, latitudeAt + 24),
    ]),
    position(51, 28, 40.12),
    position(0, 0, 5.31),
  ]);
  const body = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
  const start = Buffer.from([0xff, 0xe1, 0, 0]);
  start.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([start, body]);
}

/**
 * A photo as a phone writes it, with a GPS position. The size is that of the stored pixels, red on the left and blue on
 * the right. Seen upright it is turned: its width is the stored height, and red is at the top.
 */
export async function phonePhoto(page: Page, stored = { width: 80, height: 40 }): Promise<Buffer> {
  const plain = await page.evaluate(async ({ width, height }) => {
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const context = canvas.getContext("2d")!;
    context.fillStyle = "red";
    context.fillRect(0, 0, width / 2, height);
    context.fillStyle = "blue";
    context.fillRect(width / 2, 0, width / 2, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.95));
    return [...new Uint8Array(await blob!.arrayBuffer())];
  }, stored);
  const jpeg = Buffer.from(plain);
  // The EXIF block comes right after the two bytes that start a JPEG.
  return Buffer.concat([jpeg.subarray(0, 2), exifSegment(), jpeg.subarray(2)]);
}

/** The markers of the segments in front of the picture data. */
export function segmentMarkers(jpeg: Buffer): number[] {
  const markers: number[] = [];
  let at = 2;
  while (jpeg[at] === 0xff && jpeg[at + 1] !== 0xda) {
    markers.push(jpeg[at + 1]!);
    at += 2 + jpeg.readUInt16BE(at + 2);
  }
  return markers;
}

/** The size of the stored pixels, before any orientation is applied. */
export function storedSize(jpeg: Buffer): { width: number; height: number } {
  // The frame header, baseline (0xc0) or progressive (0xc2): marker, length, precision, height, width.
  const at = Math.max(jpeg.indexOf(Buffer.from([0xff, 0xc0])), jpeg.indexOf(Buffer.from([0xff, 0xc2])));
  return { width: jpeg.readUInt16BE(at + 7), height: jpeg.readUInt16BE(at + 5) };
}

/** The colours a visitor sees at the top and the bottom of the picture. */
export function shownColours(page: Page, image: Buffer) {
  return page.evaluate(async (bytes) => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: "image/jpeg" }));
    const canvas = Object.assign(document.createElement("canvas"), { width: bitmap.width, height: bitmap.height });
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    const colourAt = (x: number, y: number) => {
      const [r = 0, , b = 0] = context.getImageData(x, y, 1, 1).data;
      return r > b ? "red" : "blue";
    };
    return { top: colourAt(2, 2), bottom: colourAt(2, bitmap.height - 3) };
  }, [...image]);
}
