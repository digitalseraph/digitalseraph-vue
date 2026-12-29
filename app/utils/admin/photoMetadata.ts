const JPEG_TYPE = "image/jpeg";
const JPEG_QUALITY = 0.9;
/** The first bytes of every JPEG, as in server/utils/media.ts. */
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];

async function isJpeg(file: Blob): Promise<boolean> {
  const start = new Uint8Array(await file.slice(0, JPEG_SIGNATURE.length).arrayBuffer());
  return JPEG_SIGNATURE.every((byte, i) => start[i] === byte);
}

/** The picture alone, upright, as a new JPEG. */
async function redraw(photo: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(photo, { imageOrientation: "from-image" });
  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No canvas to draw the photo on");
    context.drawImage(bitmap, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, JPEG_TYPE, JPEG_QUALITY));
    if (blob?.type !== JPEG_TYPE) throw new Error("The photo could not be exported as a JPEG");
    return blob;
  } finally {
    bitmap.close();
  }
}

/**
 * The file to upload. A JPEG is drawn again without its hidden data, because cameras store the place a photo was
 * taken in it and uploads are public. Rejects when that fails: never upload the original instead.
 * Any other file is returned unchanged.
 */
export async function withoutPhotoMetadata(file: File): Promise<File> {
  if (!(await isJpeg(file))) return file;
  // Typed by its bytes, so a wrong type cannot stop the browser from decoding it.
  const clean = await redraw(new Blob([file], { type: JPEG_TYPE }));
  return new File([clean], file.name, { type: JPEG_TYPE });
}
