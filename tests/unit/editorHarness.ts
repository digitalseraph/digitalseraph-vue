import { vi } from "vitest";
import type { UploadResult } from "#shared/types/admin";
import { createMarkdownEditor, type MarkdownEditorHandle } from "~/utils/admin/markdownEditor";

type Upload = { file: File; resolve: (result: UploadResult) => void; reject: (error: unknown) => void };

export const file = (name: string, type: string, content: BlobPart = "x") => new File([content], name, { type });
export const png = (name = "shot.png") => file(name, "image/png");

export function transfer(files: File[], text = ""): DataTransfer {
  const data = new DataTransfer();
  for (const f of files) data.items.add(f);
  if (text) data.setData("text/plain", text);
  return data;
}

/** Mounts the real editor; every upload waits until the test answers it. */
export function openEditor(value = "") {
  const parent = document.body.appendChild(document.createElement("div"));
  const uploads: Upload[] = [];
  const changes = vi.fn<(text: string) => void>();
  const running = vi.fn<(count: number) => void>();
  const errors = vi.fn<(message: string) => void>();
  const editor: MarkdownEditorHandle = createMarkdownEditor({
    parent,
    value,
    label: "Body",
    describedBy: "hint",
    onChange: changes,
    upload: (f) => new Promise((resolve, reject) => uploads.push({ file: f, resolve, reject })),
    onUploading: running,
    onUploadError: errors,
  });
  const { view } = editor;
  const text = () => view.state.doc.toString();
  /** Types at the cursor, or replaces a range, as one step of the undo history. */
  const type = (insert: string, from = view.state.selection.main.from, to = view.state.selection.main.to) =>
    view.dispatch({ changes: { from, to, insert }, selection: { anchor: from + insert.length }, userEvent: "input.type" });
  /** Sends an event the way the browser does and says whether the browser's own action was stopped. */
  const send = (name: string, props: Record<string, unknown>, target: EventTarget = view.contentDOM) => {
    const event = Object.assign(new Event(name, { bubbles: true, cancelable: true }), props);
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const paste = (files: File[], pasted = "") => send("paste", { clipboardData: transfer(files, pasted) });
  const press = (key: string, code: number, keys: KeyboardEventInit = {}) =>
    view.contentDOM.dispatchEvent(new KeyboardEvent("keydown", { key, keyCode: code, bubbles: true, cancelable: true, ...keys } as KeyboardEventInit));
  const close = () => {
    editor.destroy();
    parent.remove();
  };
  return { editor, view, parent, uploads, changes, running, errors, text, type, send, paste, press, close };
}

export type EditorHarness = ReturnType<typeof openEditor>;
