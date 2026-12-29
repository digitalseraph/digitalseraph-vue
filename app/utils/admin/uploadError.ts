import { ImageRefusal, type RefusalReason } from "./imageMetadata/refusal";

// Sentences for the author. The error itself is never shown or logged: it holds the request's CSRF token.

export const NOT_AN_IMAGE = "Only images can be added here: PNG, JPEG, GIF, WebP or AVIF.";

// Both facts come from shared/images.ts.
const tooLarge = (name: string) => `"${name}" is too large. An image can be up to 10 MB.`;
const unsupported = (name: string) => `"${name}" is not a supported image. Use PNG, JPEG, GIF, WebP or AVIF.`;
const notUploaded = (name: string) => `"${name}" was not uploaded. Add it again.`;

const REFUSALS: Record<RefusalReason, (name: string) => string> = {
  tooLarge,
  unsupported,
  unreadable: (name) =>
    `"${name}" was not uploaded because the file could not be read. Check that it is still there and that you can open it, then add it again.`,
  damaged: (name) =>
    `"${name}" was not uploaded because the file is incomplete or damaged. Open it in an image editor, save it as a new file and add that.`,
  hidden: (name) =>
    `"${name}" was not uploaded because it holds hidden data, such as a comment or the place it was taken. Open it in an image editor, save a copy without metadata and add that.`,
  turned: (name) =>
    `"${name}" was not uploaded because its rotation is stored in hidden data that has to be removed. Open it in an image editor, save a copy that is the right way up and add that.`,
  photo: (name) =>
    `"${name}" was not uploaded because its hidden data, such as the place it was taken, could not be removed. Open it in an image editor, save it as a new JPEG and add that.`,
};

/** Why an image was not sent at all. */
export const imageErrorMessage = (fileName: string, error: unknown): string =>
  (error instanceof ImageRefusal ? REFUSALS[error.reason] : notUploaded)(fileName);

/** Why an upload failed, from the status of its answer. */
export function uploadErrorMessage(fileName: string, error: unknown): string {
  const status = (error as { statusCode?: number } | null | undefined)?.statusCode;
  if (status === 413) return tooLarge(fileName);
  if (status === 415) return unsupported(fileName);
  if (status === undefined) {
    return `"${fileName}" was not uploaded because the server did not answer. Check the connection and add it again.`;
  }
  return notUploaded(fileName);
}
