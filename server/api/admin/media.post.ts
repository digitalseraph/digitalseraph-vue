import { createError, defineEventHandler, getRequestHeader, readRawBody } from "h3";
import type { UploadResult } from "../../../shared/types/admin";
import { CONTENT_TYPES, MAX_UPLOAD_BYTES, MEDIA_CACHE_CONTROL, mediaKey, sniffImageType, useMedia } from "../../utils/media";

const tooLarge = () => createError({ statusCode: 413, statusMessage: "Image is too large" });

// The body is the raw file, so the size and magic-byte checks stand in for a schema.
export default defineEventHandler(async (event): Promise<UploadResult> => {
  const bucket = useMedia(event);
  // A cheap refusal before reading; the length of the bytes actually read is what is enforced.
  if (Number(getRequestHeader(event, "content-length")) > MAX_UPLOAD_BYTES) throw tooLarge();
  const bytes = await readRawBody(event, false);
  if (!bytes?.length || bytes.length > MAX_UPLOAD_BYTES) throw tooLarge();

  const type = sniffImageType(bytes);
  if (!type) throw createError({ statusCode: 415, statusMessage: "Unsupported image type" });

  const key = await mediaKey(bytes, type);
  await bucket.put(key, bytes, { httpMetadata: { contentType: CONTENT_TYPES[type], cacheControl: MEDIA_CACHE_CONTROL } });
  return { key, url: `/media/${key}` };
});
