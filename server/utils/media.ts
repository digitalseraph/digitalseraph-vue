import { createError, type H3Event } from "h3";
import type { R2Bucket } from "@cloudflare/workers-types";
import type { ImageType } from "#shared/images";

export { CONTENT_TYPES, MAX_UPLOAD_BYTES, sniffImageType } from "#shared/images";

export const MEDIA_CACHE_CONTROL = "public, max-age=31536000, immutable";
export const MEDIA_KEY_PATTERN = /^[a-f0-9]{32}\.(png|jpg|gif|webp|avif)$/;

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
