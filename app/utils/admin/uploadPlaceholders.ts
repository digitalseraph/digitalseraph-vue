import { isolateHistory } from "@codemirror/commands";
import { Transaction, type EditorState, type TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { UPLOADING, altText, imageMarkdown, occurrences, uploadAddress, uploadLabel, uploadPlaceholder } from "./imageInsert";

/** An upload that is done, with the address of its image, or null when it failed. */
export interface FinishedUpload {
  id: string;
  name: string;
  url: string | null;
}

export const keptOutOfHistory = Transaction.addToHistory.of(false);

/**
 * Replaces the placeholder as it was inserted. It is removed outside the undo history and only the image is added to
 * it, so undo takes the image away and shows no placeholder.
 */
function replacePlaceholder(state: EditorState, { id, name, url }: FinishedUpload): Transaction[] {
  const ranges = occurrences(state.doc.toString(), uploadPlaceholder(name, id));
  if (!ranges.length) return [];
  const removal = state.update({ changes: ranges, annotations: keptOutOfHistory });
  if (!url) return [removal];
  const text = imageMarkdown(altText(name), url);
  const insertion = removal.state.update({
    changes: ranges.map(({ from }) => ({ from: removal.changes.mapPos(from), insert: text })),
    selection: state.selection.map(state.changes(ranges.map((range) => ({ ...range, insert: text })))),
    annotations: isolateHistory.of("full"),
    userEvent: "input",
  });
  return [removal, insertion];
}

/**
 * The placeholder with a name that the author typed: only its address becomes that of the image. After a failed upload
 * the address goes and `![My cat]` stays, which blocks nothing and loses none of the author's words.
 */
function replaceAddress(state: EditorState, { id, url }: FinishedUpload): TransactionSpec | null {
  const text = state.doc.toString();
  const address = uploadAddress(id);
  // The author can have deleted a bracket. Without an image the brackets that are left go too.
  const parts = url ? [address] : [`(${address})`, `(${address}`, address];
  const ranges = parts.map((part) => occurrences(text, part)).find((found) => found.length);
  return ranges ? { changes: ranges.map((range) => ({ ...range, insert: url ?? "" })) } : null;
}

/** Undo can take the author's name back after that, which leaves the first name without its address. */
function removeOldName(state: EditorState, { name, url }: FinishedUpload): TransactionSpec | null {
  const text = state.doc.toString();
  const label = `![${uploadLabel(name)}]`;
  if (url) {
    const ranges = occurrences(text, `${label}(${url}`).map(({ from }) => ({ from: from + 2, to: from + 2 + UPLOADING.length }));
    return ranges.length ? { changes: ranges } : null;
  }
  // With an address it belongs to another upload of a file with this name.
  const ranges = occurrences(text, label).filter(({ to }) => text[to] !== "(");
  return ranges.length ? { changes: ranges } : null;
}

/** Puts the image where the placeholder is, or takes the placeholder away. True when the document changed. */
export function settleUpload(view: EditorView, done: FinishedUpload): boolean {
  const whole = replacePlaceholder(view.state, done);
  if (whole.length) view.dispatch(whole);
  let hasChanged = whole.length > 0;
  for (const step of [replaceAddress, removeOldName]) {
    const spec = step(view.state, done);
    if (!spec) continue;
    view.dispatch({ ...spec, annotations: keptOutOfHistory });
    hasChanged = true;
  }
  return hasChanged;
}
