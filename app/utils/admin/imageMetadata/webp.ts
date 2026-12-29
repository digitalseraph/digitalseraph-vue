import { joined, textAt, viewOf } from "./bytes";
import { assertUpright } from "./exif";
import { assertIntact } from "./refusal";

// https://developers.google.com/speed/webp/docs/riff_container (RFC 9649, section 2)
const CHUNK_HEAD = 8;
/** `RIFF`, the size and `WEBP`. */
const FILE_HEAD = 12;
const HEADER_LENGTH = 10;
/** Position, size, duration and flags in front of the picture of a frame. */
const FRAME_HEAD = 16;
/** The flags of VP8X that stay: colour profile, transparency and animation. Exif and XMP go, the others must be 0. */
const KEPT_FLAGS = 0x20 | 0x10 | 0x02;

const PICTURE = new Set(["VP8 ", "VP8L"]);
const KEPT_IN_FILE = new Set(["VP8X", "ICCP", "ANIM", "ANMF", "ALPH", ...PICTURE]);
const KEPT_IN_FRAME = new Set(["ALPH", ...PICTURE]);

interface Chunk {
  type: string;
  data: Uint8Array;
}

function readChunks(bytes: Uint8Array): Chunk[] {
  const view = viewOf(bytes);
  const chunks: Chunk[] = [];
  for (let at = 0; at < bytes.length; ) {
    assertIntact(at + CHUNK_HEAD <= bytes.length);
    const start = at + CHUNK_HEAD;
    const length = view.getUint32(at + 4, true);
    const end = start + length + (length % 2);
    assertIntact(end <= bytes.length);
    chunks.push({ type: textAt(bytes, at, at + 4), data: bytes.subarray(start, start + length) });
    at = end;
  }
  return chunks;
}

/** The chunk with its own head. An odd length is filled up with a new 0, because the old byte could hold anything. */
function writeChunk({ type, data }: Chunk): Uint8Array {
  const result = new Uint8Array(CHUNK_HEAD + data.length + (data.length % 2));
  result.set([...type].map((c) => c.charCodeAt(0)));
  viewOf(result).setUint32(4, data.length, true);
  result.set(data, CHUNK_HEAD);
  return result;
}

function cleanHeader(data: Uint8Array): Uint8Array {
  assertIntact(data.length >= HEADER_LENGTH);
  // The three bytes after the flags are reserved and must be 0. The size of the picture follows.
  return joined([Uint8Array.of(data[0]! & KEPT_FLAGS, 0, 0, 0), data.subarray(4, HEADER_LENGTH)]);
}

function cleanFrame(data: Uint8Array): Uint8Array {
  assertIntact(data.length >= FRAME_HEAD);
  const chunks = readChunks(data.subarray(FRAME_HEAD)).filter(({ type }) => KEPT_IN_FRAME.has(type));
  assertIntact(chunks.some(({ type }) => PICTURE.has(type)));
  return joined([data.subarray(0, FRAME_HEAD), ...chunks.map(writeChunk)]);
}

function cleanChunk({ type, data }: Chunk): Chunk {
  if (type === "VP8X") return { type, data: cleanHeader(data) };
  if (type === "ANMF") return { type, data: cleanFrame(data) };
  return { type, data };
}

/** The WebP without its hidden data. The picture data is copied as it is, so no pixel changes. */
export function withoutWebpMetadata(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  assertIntact(bytes.length >= FILE_HEAD);
  const end = CHUNK_HEAD + viewOf(bytes).getUint32(4, true);
  assertIntact(end >= FILE_HEAD && end <= bytes.length);
  // Bytes after the size that the file gives are not part of the picture.
  const chunks = readChunks(bytes.subarray(FILE_HEAD, end));
  for (const { type, data } of chunks) if (type === "EXIF") assertUpright(data);

  const kept = chunks.filter(({ type }) => KEPT_IN_FILE.has(type)).map(cleanChunk);
  assertIntact(kept.some(({ type }) => PICTURE.has(type) || type === "ANMF"));
  const body = joined([bytes.subarray(CHUNK_HEAD, FILE_HEAD), ...kept.map(writeChunk)]);
  return joined([writeChunk({ type: "RIFF", data: body })]);
}
