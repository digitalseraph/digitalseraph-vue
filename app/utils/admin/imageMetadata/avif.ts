import { textAt, viewOf } from "./bytes";
import { ImageRefusal, assertIntact } from "./refusal";

// An AVIF is made of boxes in boxes (ISO/IEC 14496-12). Its pictures and its hidden data are items in a list (ISO/IEC
// 23008-12). https://aomediacodec.github.io/av1-avif/ has the kinds of items a picture is made of.
const FILE_BOXES = new Set(["ftyp", "meta", "moov", "mdat", "free", "skip"]);
const PICTURE_ITEMS = new Set(["av01", "grid", "iovl", "iden", "tmap", "sato"]);
/** User data, data of another program, XML and descriptions. */
const HIDDEN_BOXES = new Set(["udta", "uuid", "xml ", "bxml", "udes"]);
/** The boxes to look into, by the box they are in, and how many bytes of their own they start with. */
const INNER_BOXES: Record<string, Record<string, number>> = {
  file: { meta: 4, moov: 0 },
  moov: { meta: 4, trak: 0 },
  trak: { meta: 4, mdia: 0 },
  mdia: { minf: 0 },
  meta: { iprp: 0 },
  iprp: { ipco: 0 },
};
/** How Exif and XMP start. Finds what no list of items names. */
const HIDDEN_TEXT = ["Exif\0\0", "http://ns.adobe.com/", "<x:xmpmeta", "<?xpacket"];

interface Box {
  type: string;
  /** Where its content starts and ends in the file. */
  start: number;
  end: number;
}

function readBoxes(bytes: Uint8Array, start: number, end: number): Box[] {
  const view = viewOf(bytes);
  const boxes: Box[] = [];
  for (let at = start; at < end; ) {
    assertIntact(at + 8 <= end);
    const shortLength = view.getUint32(at);
    const head = shortLength === 1 ? 16 : 8;
    assertIntact(at + head <= end);
    // A length of 1 means that the real one follows in 8 bytes, 0 that the box is the last of the file.
    const length = shortLength === 1 ? Number(view.getBigUint64(at + 8)) : shortLength || bytes.length - at;
    assertIntact(length >= head && at + length <= end);
    boxes.push({ type: textAt(bytes, at + 4, at + 8), start: at + head, end: at + length });
    at += length;
  }
  return boxes;
}

/** Stops at an item that is not part of the picture, such as Exif or XMP. */
function checkItems(bytes: Uint8Array, { start, end }: Box): void {
  assertIntact(start + 8 <= end);
  const view = viewOf(bytes);
  const isShort = bytes[start] === 0;
  const count = isShort ? view.getUint16(start + 4) : view.getUint32(start + 4);
  const entries = readBoxes(bytes, start + (isShort ? 6 : 8), end);
  assertIntact(entries.length === count);
  for (const entry of entries) {
    const version = bytes[entry.start];
    // Older versions do not say what kind of item it is.
    assertIntact(entry.type === "infe" && (version === 2 || version === 3));
    // Version and flags, the number of the item (longer in version 3) and its protection are in front of the type.
    const type = entry.start + (version === 2 ? 8 : 10);
    assertIntact(type + 4 <= entry.end);
    if (!PICTURE_ITEMS.has(textAt(bytes, type, type + 4))) throw new ImageRefusal("hidden");
  }
}

function checkBoxes(bytes: Uint8Array, boxes: Box[], parent: string): void {
  for (const box of boxes) {
    const { type, start, end } = box;
    const isEmptySpace = type === "free" || type === "skip";
    if (HIDDEN_BOXES.has(type)) throw new ImageRefusal("hidden");
    if (isEmptySpace && bytes.subarray(start, end).some((byte) => byte !== 0)) throw new ImageRefusal("hidden");
    if (type === "iinf") checkItems(bytes, box);
    const ownBytes = INNER_BOXES[parent]?.[type];
    if (ownBytes !== undefined) checkBoxes(bytes, readBoxes(bytes, start + ownBytes, end), type);
  }
}

/** The same AVIF, or a refusal when it holds anything but its pictures. */
export function withoutAvifMetadata<T extends Uint8Array>(bytes: T): T {
  const boxes = readBoxes(bytes, 0, bytes.length);
  assertIntact(boxes[0]?.type === "ftyp" && ["meta", "mdat"].every((needed) => boxes.some(({ type }) => type === needed)));
  if (boxes.some(({ type }) => !FILE_BOXES.has(type))) throw new ImageRefusal("hidden");
  checkBoxes(bytes, boxes, "file");
  const text = new TextDecoder("latin1").decode(bytes);
  if (HIDDEN_TEXT.some((start) => text.includes(start))) throw new ImageRefusal("hidden");
  return bytes;
}
