import { textAt } from "./bytes";
import { ImageRefusal, assertIntact } from "./refusal";

// https://www.w3.org/Graphics/GIF/spec-gif89a.txt
/** The signature and the screen descriptor. The last bytes of both descriptors say how long their colour table is. */
const FILE_HEAD = 13;
const SCREEN_FLAGS = 10;
const IMAGE_HEAD = 10;
const IMAGE_FLAGS = 9;

const IMAGE = 0x2c;
const EXTENSION = 0x21;
const END = 0x3b;
const FRAME_CONTROL = 0xf9;
const COMMENT = 0xfe;
const APPLICATION = 0xff;
/** The loop of an animation, under both of its names, and the colour profile. */
const HARMLESS_APPLICATIONS = new Set(["NETSCAPE2.0", "ANIMEXTS1.0", "ICCRGBG1012"]);

const colourTableLength = (flags: number): number => (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0);
const isBlank = (bytes: Uint8Array): boolean => bytes.every((byte) => byte === 0 || byte === 0x20);

/** Where the blocks of data that start here end. Each has its length in front, and a length of 0 ends them. */
function endOfBlocks(bytes: Uint8Array, start: number): number {
  let at = start;
  while (at < bytes.length && bytes[at] !== 0) at += bytes[at]! + 1;
  assertIntact(at < bytes.length);
  return at + 1;
}

/** Whether an extension only helps to show the frames. A comment is free text, so only an empty one is harmless. */
function isHarmless(bytes: Uint8Array, start: number, end: number): boolean {
  const label = bytes[start + 1];
  if (label === FRAME_CONTROL) return true;
  if (label === COMMENT) return end - start === 3 || (bytes[start + 2]! + 4 === end - start && isBlank(bytes.subarray(start + 3, end)));
  return label === APPLICATION && bytes[start + 2] === 11 && HARMLESS_APPLICATIONS.has(textAt(bytes, start + 3, start + 14));
}

/** The same GIF, or a refusal when it holds anything but its frames, their colours and the loop. */
export function withoutGifMetadata<T extends Uint8Array>(bytes: T): T {
  assertIntact(bytes.length > FILE_HEAD);
  let at = FILE_HEAD + colourTableLength(bytes[SCREEN_FLAGS]!);
  let hasFrame = false;
  while (bytes[at] !== END) {
    const start = at;
    if (bytes[start] === IMAGE) {
      assertIntact(start + IMAGE_HEAD < bytes.length);
      // One byte in front of the blocks gives the size of the first code.
      at = endOfBlocks(bytes, start + IMAGE_HEAD + colourTableLength(bytes[start + IMAGE_FLAGS]!) + 1);
      hasFrame = true;
    } else {
      // Also stops at the end of the file, where there is no byte.
      assertIntact(bytes[start] === EXTENSION);
      at = endOfBlocks(bytes, start + 2);
      if (!isHarmless(bytes, start, at)) throw new ImageRefusal("hidden");
    }
  }
  assertIntact(hasFrame);
  if (!isBlank(bytes.subarray(at + 1))) throw new ImageRefusal("hidden");
  return bytes;
}
