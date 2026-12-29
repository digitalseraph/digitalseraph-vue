import { joined, textAt, viewOf } from "./bytes";
import { assertUpright } from "./exif";
import { assertIntact } from "./refusal";

// https://www.w3.org/TR/png-3/ - sections 5.3 (layout of a chunk) and 5.6 (all chunks and their order)
const SIGNATURE_LENGTH = 8;
/** The length and the type in front of the data, and the checksum after it. */
const CHUNK_HEAD = 8;
const CHUNK_FRAME = 12;

/**
 * What a browser needs to show the picture: the pixels, the transparency, the frames of an animation and the colours.
 * Everything else goes: Exif, text, times, print size, suggested palettes with their names and what nobody knows.
 */
const KEPT = new Set([
  "IHDR", "PLTE", "IDAT", "IEND", "tRNS",
  "acTL", "fcTL", "fdAT",
  "cHRM", "gAMA", "iCCP", "sBIT", "sRGB", "cICP", "mDCV", "cLLI",
]);

/** A type that starts with a capital letter: a picture cannot be shown right without this chunk. */
const isCritical = (type: string): boolean => /^[A-Z]/.test(type);

/** The PNG without its hidden data. The chunks that stay are copied as they are, so no pixel changes. */
export function withoutPngMetadata(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const view = viewOf(bytes);
  const kept = [bytes.subarray(0, SIGNATURE_LENGTH)];
  let hasPicture = false;
  let type = "";
  // Ends at IEND, so bytes after the end of the picture go too.
  for (let at = SIGNATURE_LENGTH; type !== "IEND"; ) {
    assertIntact(at + CHUNK_FRAME <= bytes.length);
    const length = view.getUint32(at);
    const end = at + CHUNK_FRAME + length;
    assertIntact(end <= bytes.length);
    type = textAt(bytes, at + 4, at + CHUNK_HEAD);
    assertIntact(type === "IHDR" ? at === SIGNATURE_LENGTH : at > SIGNATURE_LENGTH);
    assertIntact(type !== "IEND" || length === 0);

    if (type === "eXIf") assertUpright(bytes.subarray(at + CHUNK_HEAD, at + CHUNK_HEAD + length));
    if (KEPT.has(type)) kept.push(bytes.subarray(at, end));
    else assertIntact(!isCritical(type));
    hasPicture ||= type === "IDAT";
    at = end;
  }
  assertIntact(hasPicture);
  return joined(kept);
}
