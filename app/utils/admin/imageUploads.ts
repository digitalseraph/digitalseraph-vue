import { isolateHistory } from "@codemirror/commands";
import { Transaction, type EditorState, type Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import type { UploadResult } from "#shared/types/admin";
import { altText, imageFiles, imageMarkdown, pastedImages, placeholderRanges, uploadPlaceholder } from "./imageInsert";
import { withoutPhotoMetadata } from "./photoMetadata";
import { NOT_AN_IMAGE, photoErrorMessage, uploadErrorMessage } from "./uploadError";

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

const keptOutOfHistory = Transaction.addToHistory.of(false);

/**
 * Replaces the placeholder of an upload with `text`; null when it is not in the document. The placeholder is removed
 * outside the undo history and only the image is added to it, so undo takes the image away and shows no placeholder.
 */
function replacePlaceholder(state: EditorState, id: string, text: string): Transaction[] | null {
  const ranges = placeholderRanges(state.doc.toString(), id);
  if (!ranges.length) return null;
  const removal = state.update({ changes: ranges, annotations: keptOutOfHistory });
  if (!text) return [removal];
  const insertion = removal.state.update({
    changes: ranges.map(({ from }) => ({ from: removal.changes.mapPos(from), insert: text })),
    selection: state.selection.map(state.changes(ranges.map((range) => ({ ...range, insert: text })))),
    annotations: isolateHistory.of("full"),
    userEvent: "input",
  });
  return [removal, insertion];
}

/** Uploads one image: its Markdown, or no text and the reason why it failed. */
async function send(file: File, upload: ImageUploadOptions["upload"], isClosed: () => boolean): Promise<{ text: string; problem?: string }> {
  let image: File;
  try {
    image = await withoutPhotoMetadata(file);
  } catch {
    return { text: "", problem: photoErrorMessage(file.name) };
  }
  if (isClosed()) return { text: "" };
  try {
    const { url } = await upload(image);
    return { text: imageMarkdown(altText(file.name), url) };
  } catch (error) {
    return { text: "", problem: uploadErrorMessage(file.name, error) };
  }
}

type Insert = (view: EditorView, images: File[], at: number) => void;

/** Finds the images in a paste or a drop and where they go. Anything else is left to CodeMirror, except other files. */
function imageEvents(insert: Insert, onUploadError: ImageUploadOptions["onUploadError"]): Extension {
  return EditorView.domEventHandlers({
    paste(event, view) {
      const images = pastedImages(event.clipboardData);
      if (!images.length) return false;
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

/** Uploads pasted and dropped images. A placeholder in the text holds the place of each one until it is done. */
export function createImageUploads({ upload, onUploading, onUploadError }: ImageUploadOptions): ImageUploads {
  /** What replaces the placeholder of each upload that is done, nothing for a failed one. Kept, because undo can bring a deleted placeholder back. */
  const finished = new Map<string, string>();
  let running = 0;
  let isClosed = false;

  function settle(view: EditorView): boolean {
    let hasChanged = false;
    for (const [id, text] of finished) {
      const transactions = replacePlaceholder(view.state, id, text);
      if (!transactions) continue;
      view.dispatch(transactions);
      hasChanged = true;
    }
    return hasChanged;
  }

  async function run(view: EditorView, file: File, id: string): Promise<void> {
    const { text, problem } = await send(file, upload, () => isClosed);
    if (isClosed) return;
    finished.set(id, text);
    settle(view);
    running -= 1;
    onUploading(running);
    if (problem) onUploadError(problem);
  }

  const insert: Insert = (view, images, at) => {
    const uploads = images.map((file) => ({ file, id: crypto.randomUUID().slice(0, 8) }));
    const placeholders = uploads.map(({ file, id }) => uploadPlaceholder(file.name, id)).join("\n\n");
    view.dispatch({
      changes: { from: at, insert: placeholders },
      selection: { anchor: at + placeholders.length },
      annotations: keptOutOfHistory,
      scrollIntoView: true,
    });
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
