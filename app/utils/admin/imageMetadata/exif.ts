import { textAt, viewOf } from "./bytes";
import { ImageRefusal, assertIntact } from "./refusal";

// Exif data is a TIFF file: https://www.w3.org/TR/png-3/#eXIf has the first bytes, the rest is in TIFF 6.0, section 2.
const PREFIX = "Exif\0\0";
const HEADER_LENGTH = 8;
const ENTRY_LENGTH = 12;
const ORIENTATION = 0x0112;
const NORMAL = 1;
const LAST_ORIENTATION = 8;

/** The orientation in Exif data, 1 when it says nothing about it. */
export function exifOrientation(data: Uint8Array): number {
  // JPEG needs this prefix. Some programs also write it where it does not belong.
  const tiff = textAt(data, 0, PREFIX.length) === PREFIX ? data.subarray(PREFIX.length) : data;
  assertIntact(tiff.length >= HEADER_LENGTH);
  const view = viewOf(tiff);
  const start = textAt(tiff, 0, 4);
  assertIntact(start === "II*\0" || start === "MM\0*");
  const isLittle = start.startsWith("I");

  const directory = view.getUint32(4, isLittle);
  assertIntact(directory + 2 <= tiff.length);
  const count = view.getUint16(directory, isLittle);
  const entries = directory + 2;
  assertIntact(entries + count * ENTRY_LENGTH <= tiff.length);
  for (let at = entries; at < entries + count * ENTRY_LENGTH; at += ENTRY_LENGTH) {
    if (view.getUint16(at, isLittle) !== ORIENTATION) continue;
    const value = view.getUint16(at + 8, isLittle);
    return value >= NORMAL && value <= LAST_ORIENTATION ? value : NORMAL;
  }
  return NORMAL;
}

/** Stops at a picture that would turn when this Exif data goes. */
export function assertUpright(exif: Uint8Array): void {
  if (exifOrientation(exif) !== NORMAL) throw new ImageRefusal("turned");
}
