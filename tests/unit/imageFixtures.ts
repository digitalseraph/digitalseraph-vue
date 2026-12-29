import { readFileSync } from "node:fs";

/** Small real images. All but the clean ones carry the word PLANTED, and most a position, as hidden data. */
export type ImageFixture =
  | "photo.png" | "animated.png" | "turned.png"
  | "photo.webp" | "animated.webp" | "turned.webp"
  | "animated.gif" | "commented.gif" | "xmp.gif"
  | "clean.avif" | "hidden.avif";

export const imageFile = (name: ImageFixture) => new Uint8Array(readFileSync(`tests/fixtures/images/${name}`));

export const ascii = (text: string): number[] => [...text].map((c) => c.charCodeAt(0));
export const latin1 = (bytes: Uint8Array): string => Buffer.from(bytes).toString("latin1");
export const join = (...parts: (Uint8Array | number[])[]): Uint8Array<ArrayBuffer> => Uint8Array.from(parts.flatMap((part) => [...part]));
export const bigEndian = (n: number): number[] => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
export const littleEndian = (n: number): number[] => bigEndian(n).reverse();

/** Exif data with one directory entry: the orientation. */
export function exifWithOrientation(value: number, order: "II" | "MM" = "II"): number[] {
  const short = (n: number) => (order === "II" ? [n, 0] : [0, n]);
  const long = order === "II" ? littleEndian : bigEndian;
  return [...ascii(order), ...short(42), ...long(8), ...short(1), ...(order === "II" ? [0x12, 1] : [1, 0x12]), ...short(3), ...long(1), ...short(value), 0, 0, ...long(0)];
}
