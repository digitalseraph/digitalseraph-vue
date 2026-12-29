import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import type { UploadResult } from "#shared/types/admin";
import { imageFiles, pastedImages, uploadId, uploadPlaceholder } from "./imageInsert";
import { withoutPhotoMetadata } from "./photoMetadata";
import { keptOutOfHistory, settleUpload, type FinishedUpload } from "./uploadPlaceholders";
import { NOT_AN_IMAGE, imageErrorMessage, uploadErrorMessage } from "./uploadError";

export interface ImageUploadOptions {
  upload: (file: File) => Promise<UploadResult>;
  /** The number of running uploads, on every change. */
  onUploading: (count: number) => void;
  /** A sentence for the author. */
  onUploadError: (message: string) => void;
}

export interface ImageUploads {
  /** Handles the paste and the drop of images. */
  extension: Extension;
  /** Puts finished images where their placeholders are; true when the document changed. */
  settle(view: EditorView): boolean;
  /** No upload that is still running changes or reports anything after this. */
  close(): void;
}

type Upload = ImageUploadOptions["upload"];

/** Runs tasks one after the other, whether or not the one before failed. */
function oneAtATime(): <T>(task: () => Promise<T>) => Promise<T> {
  let last: Promise<unknown> = Promise.resolve();
  return (task) => {
    const result = last.then(task);
    // Only for the order. The caller gets `result` and its error.
    last = result.catch(() => undefined);
    return result;
  };
}

/** Uploads one image: its address, or null and the reason why it failed. */
async function send(file: File, prepare: () => Promise<File>, upload: Upload, isClosed: () => boolean): Promise<{ url: string | null; problem?: string }> {
  let image: File;
  try {
    image = await prepare();
  } catch (error) {
    return { url: null, problem: imageErrorMessage(file.name, error) };
  }
  if (isClosed()) return { url: null };
  try {
    return { url: (await upload(image)).url };
  } catch (error) {
    return { url: null, problem: uploadErrorMessage(file.name, error) };
  }
}

type Insert = (view: EditorView, images: File[], at: number) => void;

/** Finds the images in a paste or a drop and where they go. Anything else is left to CodeMirror, except other files. */
function imageEvents(insert: Insert, onUploadError: ImageUploadOptions["onUploadError"]): Extension {
  return EditorView.domEventHandlers({
    paste(event, view) {
      const data = event.clipboardData;
      const images = pastedImages(data);
      const isOnlyFiles = !!data?.files.length && !data.getData("text/plain") && !data.getData("text/uri-list");
      if (isOnlyFiles && images.length < data.files.length) onUploadError(NOT_AN_IMAGE);
      // Without text the editor would paste nothing over the selection, and so delete it.
      if (!images.length) return isOnlyFiles;
      // After the selection, not over it: a failed upload must not cost the author any text.
      insert(view, images, view.state.selection.main.to);
      return true;
    },
    drop(event, view) {
      const count = event.dataTransfer?.files.length ?? 0;
      if (!count) return false;
      const images = imageFiles(event.dataTransfer);
      if (images.length < count) onUploadError(NOT_AN_IMAGE);
      if (images.length) {
        insert(view, images, view.posAtCoords({ x: event.clientX, y: event.clientY }, false));
        view.focus();
      }
      // Handled either way: the browser would open the file instead of this page.
      return true;
    },
    dragover: (event) => event.dataTransfer?.types.includes("Files") ?? false,
  });
}

function insertPlaceholders(view: EditorView, uploads: { file: File; id: string }[], at: number): void {
  const insert = uploads.map(({ file, id }) => uploadPlaceholder(file.name, id)).join("\n\n");
  view.dispatch({
    changes: { from: at, insert },
    selection: { anchor: at + insert.length },
    annotations: keptOutOfHistory,
    scrollIntoView: true,
  });
}

/** Uploads pasted and dropped images. A placeholder in the text holds the place of each one until it is done. */
export function createImageUploads({ upload, onUploading, onUploadError }: ImageUploadOptions): ImageUploads {
  /** Kept, because undo or a loaded text can bring a placeholder back. */
  const finished: FinishedUpload[] = [];
  // A photo takes far more memory while it is drawn than as a file, and a full tab loses unsaved text.
  const prepareNext = oneAtATime();
  let running = 0;
  let isClosed = false;

  const settle = (view: EditorView): boolean => finished.map((done) => settleUpload(view, done)).includes(true);

  async function run(view: EditorView, file: File, id: string): Promise<void> {
    let problem: string | undefined;
    try {
      const prepare = () => prepareNext(async () => (isClosed ? file : await withoutPhotoMetadata(file)));
      const result = await send(file, prepare, upload, () => isClosed);
      if (isClosed) return;
      problem = result.problem;
      finished.push({ id, name: file.name, url: result.url });
      settle(view);
    } catch (error) {
      // Nothing above is expected to fail. The author still has to know that the image is missing.
      problem = imageErrorMessage(file.name, error);
    } finally {
      if (!isClosed) {
        running -= 1;
        onUploading(running);
        if (problem) onUploadError(problem);
      }
    }
  }

  const insert: Insert = (view, images, at) => {
    const uploads = images.map((file) => ({ file, id: uploadId() }));
    insertPlaceholders(view, uploads, at);
    running += uploads.length;
    onUploading(running);
    for (const { file, id } of uploads) void run(view, file, id);
  };

  return {
    extension: imageEvents(insert, onUploadError),
    settle,
    close: () => {
      isClosed = true;
    },
  };
}
