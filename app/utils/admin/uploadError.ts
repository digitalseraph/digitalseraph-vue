// Sentences for the author. The error itself is never shown or logged: it holds the request's CSRF token.

/** Why an upload failed, from the status of its answer. */
export function uploadErrorMessage(fileName: string, error: unknown): string {
  const status = (error as { statusCode?: number } | null | undefined)?.statusCode;
  // Both facts come from server/utils/media.ts.
  if (status === 413) return `"${fileName}" is too large. An image can be up to 10 MB.`;
  if (status === 415) return `"${fileName}" is not a supported image. Use PNG, JPEG, GIF, WebP or AVIF.`;
  if (status === undefined) {
    return `"${fileName}" was not uploaded because the server did not answer. Check the connection and add it again.`;
  }
  return `"${fileName}" was not uploaded. Add it again.`;
}

export const photoErrorMessage = (fileName: string): string =>
  `"${fileName}" was not uploaded because its hidden data, such as the place it was taken, could not be removed. Open it in an image editor, save it as a new JPEG and add that.`;

export const NOT_AN_IMAGE = "Only images can be added here: PNG, JPEG, GIF, WebP or AVIF.";
