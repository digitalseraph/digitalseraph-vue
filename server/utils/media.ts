import { createError, type H3Event } from "h3";
import type { R2Bucket } from "@cloudflare/workers-types";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MEDIA_CACHE_CONTROL = "public, max-age=31536000, immutable";
export const MEDIA_KEY_PATTERN = /^[a-f0-9]{32}\.(png|jpg|gif|webp|avif)$/;

export type ImageType = "png" | "jpg" | "gif" | "webp" | "avif";

// SVG is left out on purpose: served from this origin it can run script.
export const CONTENT_TYPES: Record<ImageType, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
};

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0): boolean =>
  signature.every((byte, i) => bytes[offset + i] === byte);

const ascii = (text: string): number[] => [...text].map((c) => c.charCodeAt(0));

/** The image type from the file's own magic bytes; the client's Content-Type is never trusted. */
export function sniffImageType(bytes: Uint8Array): ImageType | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpg";
  if (startsWith(bytes, ascii("GIF87a")) || startsWith(bytes, ascii("GIF89a"))) return "gif";
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) return "webp";
  if (startsWith(bytes, ascii("ftyp"), 4) && (startsWith(bytes, ascii("avif"), 8) || startsWith(bytes, ascii("avis"), 8))) return "avif";
  return null;
}

/** A content-addressed key, so identical files share one URL that never changes. */
export async function mediaKey(bytes: Uint8Array, type: ImageType): Promise<string> {
  // The cast is for TS's SharedArrayBuffer-aware typing; request bodies are never shared memory.
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource));
  const hex = Array.from(digest.subarray(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex}.${type}`;
}

/** The request's R2 bucket, from the Cloudflare `MEDIA` binding. */
export function useMedia(event: H3Event): R2Bucket {
  const bucket = event.context.cloudflare?.env?.MEDIA as R2Bucket | undefined;
  if (!bucket) throw createError({ statusCode: 500, statusMessage: "R2 binding MEDIA is missing" });
  return bucket;
}
