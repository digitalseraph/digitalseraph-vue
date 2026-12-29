import { CONTENT_TYPES, MAX_UPLOAD_BYTES, sniffImageType, type ImageType } from "#shared/images";
import { withoutAvifMetadata } from "./imageMetadata/avif";
import { withoutGifMetadata } from "./imageMetadata/gif";
import { withoutPngMetadata } from "./imageMetadata/png";
import { ImageRefusal } from "./imageMetadata/refusal";
import { withoutWebpMetadata } from "./imageMetadata/webp";

const JPEG_QUALITY = 0.9;
/** In pixels. A phone photo has about 4000: every visitor of the page would load all of it. */
const MAX_PHOTO_EDGE = 2400;
/** Enough bytes to tell every supported format. */
const SIGNATURE_LENGTH = 16;

/** Each returns the bytes to send, or throws an `ImageRefusal`. A JPEG is drawn again instead. */
const CLEANERS: Record<Exclude<ImageType, "jpg">, (bytes: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer>> = {
  png: withoutPngMetadata,
  webp: withoutWebpMetadata,
  gif: withoutGifMetadata,
  avif: withoutAvifMetadata,
};

async function readBytes(file: Blob): Promise<Uint8Array<ArrayBuffer>> {
  try {
    return new Uint8Array(await file.arrayBuffer());
  } catch (cause) {
    throw new ImageRefusal("unreadable", { cause });
  }
}

/** The size to draw a photo at: its longest edge fits, and a small photo stays as it is. */
function fittedSize({ width, height }: ImageBitmap): { width: number; height: number } {
  const scale = Math.min(1, MAX_PHOTO_EDGE / Math.max(width, height));
  const fitted = (edge: number) => Math.max(1, Math.round(edge * scale));
  return { width: fitted(width), height: fitted(height) };
}

/** The picture alone, upright and not too large for a page, as a new JPEG. */
async function redraw(photo: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(photo, { imageOrientation: "from-image" });
  try {
    const canvas = document.createElement("canvas");
    // Scaled here and not while decoding, because only the decoded photo says how large it is when upright.
    const { width, height } = fittedSize(bitmap);
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No canvas to draw the photo on");
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, CONTENT_TYPES.jpg, JPEG_QUALITY));
    if (blob?.type !== CONTENT_TYPES.jpg) throw new Error("The photo could not be exported as a JPEG");
    return blob;
  } finally {
    bitmap.close();
  }
}

async function cleanPhoto(file: File): Promise<Blob> {
  try {
    // Typed by its bytes, so a wrong type cannot stop the browser from decoding it.
    return await redraw(new Blob([file], { type: CONTENT_TYPES.jpg }));
  } catch (cause) {
    throw new ImageRefusal("photo", { cause });
  }
}

/**
 * The file to upload, without hidden data such as the place a photo was taken, because uploads are public.
 * A JPEG is drawn again. A PNG and a WebP lose only the parts that hold such data. A GIF and an AVIF must not have any.
 * Rejects with an `ImageRefusal` when the file must not be sent: never upload the original instead.
 */
export async function withoutPhotoMetadata(file: File): Promise<File> {
  const type = sniffImageType(await readBytes(file.slice(0, SIGNATURE_LENGTH)));
  if (!type) throw new ImageRefusal("unsupported");
  // Only a photo gets smaller on the way.
  if (type !== "jpg" && file.size > MAX_UPLOAD_BYTES) throw new ImageRefusal("tooLarge");
  const clean = type === "jpg" ? await cleanPhoto(file) : CLEANERS[type](await readBytes(file));
  // A new file even when nothing changed, so what is sent is what was checked.
  const image = new File([clean], file.name, { type: CONTENT_TYPES[type] });
  if (image.size > MAX_UPLOAD_BYTES) throw new ImageRefusal("tooLarge");
  return image;
}
