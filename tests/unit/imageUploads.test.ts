// @vitest-environment nuxt
import { redo, undo } from "@codemirror/commands";
import { afterEach, describe, expect, it, vi } from "vitest";
import { hasUploadPlaceholder } from "~/utils/admin/imageInsert";
import { file, openEditor, png, transfer, type EditorHarness } from "./editorHarness";

let h: EditorHarness;
const open = (value = "", cursor = value.length) => {
  h = openEditor(value);
  h.view.dispatch({ selection: { anchor: cursor } });
  return h;
};
afterEach(() => {
  h.close();
  vi.restoreAllMocks();
});

/** Waits until `count` uploads have reached the server's side. */
const started = (count: number) => vi.waitFor(() => expect(h.uploads).toHaveLength(count));
const settled = () => new Promise((resolve) => setTimeout(resolve));
const PLACEHOLDER = /!\[Uploading ([^\]]*)\]\(#upload-[\w-]+\)/;
const media = (key: string) => ({ key, url: `/media/${key}` });

async function finish(index: number, key = `${index}.png`) {
  h.uploads[index]!.resolve(media(key));
  await settled();
}
async function fail(index: number, statusCode?: number) {
  h.uploads[index]!.reject(Object.assign(new Error("secret"), statusCode ? { statusCode } : {}));
  await settled();
}

describe("pasting an image", () => {
  it("shows a placeholder at the cursor, then the image", async () => {
    open("before after", 7);
    expect(h.paste([png()])).toBe(true);
    expect(h.text()).toMatch(/^before !\[Uploading shot\.png\]\(#upload-[\w-]+\)after$/);
    expect(h.changes).toHaveBeenLastCalledWith(h.text());
    await started(1);
    await finish(0);
    expect(h.text()).toBe("before ![shot](/media/0.png)after");
    expect(h.changes).toHaveBeenLastCalledWith(h.text());
    expect(h.view.state.selection.main.head).toBe("before ![shot](/media/0.png)".length);
  });

  it("keeps selected text and puts the image after it", async () => {
    open("one two");
    h.view.dispatch({ selection: { anchor: 0, head: 3 } });
    h.paste([png()]);
    expect(h.text()).toMatch(/^one!\[Uploading .* two$/);
    await started(1);
    await fail(0, 500);
    expect(h.text()).toBe("one two");
  });

  it("leaves the text of a word processor to the editor and uploads nothing", async () => {
    open();
    h.paste([png()], "Copied words");
    await settled();
    expect(h.text()).toBe("Copied words");
    expect(h.uploads).toHaveLength(0);
  });

  it("follows the placeholder while the author types around it", async () => {
    open("tail", 0);
    h.paste([png()]);
    await started(1);
    h.type("intro ", 0, 0);
    h.type("!", h.view.state.doc.length, h.view.state.doc.length);
    const cursor = h.view.state.doc.length;
    expect(h.view.state.selection.main.head).toBe(cursor);
    await finish(0);
    expect(h.text()).toBe("intro ![shot](/media/0.png)tail!");
    expect(h.view.state.selection.main.head).toBe(h.view.state.doc.length);
  });

  it("does not let a file name break the placeholder or the image", async () => {
    open();
    h.paste([png("a]\\(b\n*c*.png")]);
    await started(1);
    await finish(0);
    expect(h.text()).toBe("![a\\]\\\\(b \\*c\\*](/media/0.png)");
  });
});

describe("alt text typed during an upload", () => {
  const NAME = "Uploading shot.png";
  /** Pastes an image after `a ` and gives it another name, as one step of the undo history. */
  async function rename(name: string) {
    open();
    h.type("a ");
    h.paste([png()]);
    await started(1);
    const at = h.text().indexOf(NAME);
    h.type(name, at, at + NAME.length);
  }

  it.each(["My cat", "a [cat] b", "a ] b", ""])("%j stays when the image arrives", async (name) => {
    await rename(name);
    const cursor = h.view.state.selection.main.head;
    await finish(0);
    expect(h.text()).toBe(`a ![${name}](/media/0.png)`);
    expect(h.view.state.selection.main.head).toBe(cursor);
    expect(h.changes).toHaveBeenLastCalledWith(h.text());
    expect(h.errors).not.toHaveBeenCalled();
  });

  it.each(["My cat", "a [cat] b"])("undo and redo of %j never show the word Uploading", async (name) => {
    await rename(name);
    await finish(0);
    undo(h.view);
    expect(h.text()).toBe("a ![shot.png](/media/0.png)");
    redo(h.view);
    expect(h.text()).toBe(`a ![${name}](/media/0.png)`);
    undo(h.view);
    undo(h.view);
    expect(h.text()).toBe("![shot.png](/media/0.png)");
  });

  it.each(["My cat", "a [cat] b"])("%j stays as text when the upload fails", async (name) => {
    await rename(name);
    await fail(0, 500);
    expect(h.text()).toBe(`a ![${name}]`);
    expect(hasUploadPlaceholder(h.text())).toBe(false);
    expect(h.errors).toHaveBeenCalledTimes(1);
  });

  it.each(["My cat", "a [cat] b"])("undo after a failure leaves no placeholder, and redo brings %j back", async (name) => {
    await rename(name);
    await fail(0, 500);
    undo(h.view);
    expect(h.text()).toBe("a ");
    redo(h.view);
    expect(h.text()).toBe(`a ${name}`);
    undo(h.view);
    undo(h.view);
    expect(h.text()).toBe("");
  });

  it("a placeholder without its last bracket still gets the address", async () => {
    open();
    h.paste([png()]);
    await started(1);
    const end = h.view.state.doc.length;
    h.type("", end - 1, end);
    await finish(0);
    expect(h.text()).toBe("![shot.png](/media/0.png");
  });

  it("a placeholder without its last bracket goes when the upload fails", async () => {
    open("a ");
    h.paste([png()]);
    await started(1);
    const end = h.view.state.doc.length;
    h.type("", end - 1, end);
    await fail(0, 500);
    expect(h.text()).toBe("a ");
  });

  it("a failure leaves the placeholder of another file with the same name alone", async () => {
    open();
    h.paste([png(), png()]);
    await started(2);
    const [, second] = h.text().split("\n\n");
    await fail(0, 500);
    expect(h.text()).toBe(`\n\n${second}`);
    await finish(1);
    expect(h.text()).toBe("\n\n![shot](/media/1.png)");
  });

  it("settles every copy, whole or edited", async () => {
    open();
    h.paste([png()]);
    await started(1);
    const copy = h.text();
    const address = copy.slice(copy.indexOf("(") + 1, -1);
    h.type(`\n![My cat](${address})\n![x](${address}`, copy.length, copy.length);
    await finish(0);
    expect(h.text()).toBe("![shot](/media/0.png)\n![My cat](/media/0.png)\n![x](/media/0.png");
  });

  it("settles every copy after a failure", async () => {
    open();
    h.paste([png()]);
    await started(1);
    const copy = h.text();
    const address = copy.slice(copy.indexOf("(") + 1, -1);
    h.type(`\n![My cat](${address})\n![x](${address}`, copy.length, copy.length);
    await fail(0, 500);
    expect(h.text()).toBe("\n![My cat]\n![x]");
  });
});

describe("a loaded text with the placeholder of a finished upload", () => {
  it("gets the image, and says so", async () => {
    open("one ");
    h.paste([png()]);
    await started(1);
    const saved = h.text();
    h.editor.setText("other");
    await finish(0);
    h.changes.mockClear();
    h.editor.setText(saved);
    expect(h.text()).toBe("one ![shot](/media/0.png)");
    expect(h.changes.mock.calls).toEqual([["one ![shot](/media/0.png)"]]);
    h.editor.setText("no placeholder");
    expect(h.changes).toHaveBeenCalledTimes(1);
  });
});

describe("a pasted file that is not an image", () => {
  const pdf = () => file("notes.pdf", "application/pdf");

  it("leaves the selected text alone and says why", () => {
    open("one two");
    h.view.dispatch({ selection: { anchor: 0, head: 3 } });
    expect(h.paste([pdf()])).toBe(true);
    expect(h.text()).toBe("one two");
    expect(h.errors.mock.calls).toEqual([["Only images can be added here: PNG, JPEG, GIF, WebP or AVIF."]]);
  });

  it("does not hold back text that comes with it", () => {
    open();
    h.paste([pdf()], "Copied words");
    expect(h.text()).toBe("Copied words");
    expect(h.errors).not.toHaveBeenCalled();
  });

  it("is named when images come with it", async () => {
    open();
    h.paste([pdf(), png()]);
    await started(1);
    expect(h.errors).toHaveBeenCalledTimes(1);
  });
});

describe("several uploads", () => {
  it("finish in any order, each in its own place", async () => {
    open();
    h.paste([png("a.png"), png("b.png")]);
    await started(2);
    expect(h.running.mock.calls).toEqual([[2]]);
    await finish(1);
    expect(h.text()).toMatch(/^!\[Uploading a\.png\]\(#upload-[\w-]+\)\n\n!\[b\]\(\/media\/1\.png\)$/);
    await finish(0);
    expect(h.text()).toBe("![a](/media/0.png)\n\n![b](/media/1.png)");
    expect(h.running.mock.calls).toEqual([[2], [1], [0]]);
  });

  it("one failure takes only its own placeholder away", async () => {
    open();
    h.paste([png("a.png")]);
    h.paste([png("b.png")]);
    await started(2);
    await fail(0, 413);
    await finish(1);
    expect(h.text()).toBe("![b](/media/1.png)");
    expect(h.errors.mock.calls).toEqual([['"a.png" is too large. An image can be up to 10 MB.']]);
    expect(h.running).toHaveBeenLastCalledWith(0);
  });
});

describe("when the placeholder is gone", () => {
  it("inserts nothing after the author deleted it", async () => {
    open("text ");
    h.paste([png()]);
    await started(1);
    h.type("", 5, h.view.state.doc.length);
    await finish(0);
    expect(h.text()).toBe("text ");
    expect(h.running).toHaveBeenLastCalledWith(0);
  });

  it("undo of that deletion gives the image, not a placeholder that never ends", async () => {
    open("text ");
    h.paste([png()]);
    await started(1);
    h.type("", 5, h.view.state.doc.length);
    await finish(0);
    undo(h.view);
    expect(h.text()).toBe("text ![shot](/media/0.png)");
    expect(h.changes).toHaveBeenLastCalledWith(h.text());
  });

  it("inserts nothing into another document", async () => {
    open("first");
    h.paste([png()]);
    await started(1);
    h.editor.setText("second");
    await finish(0);
    expect(h.text()).toBe("second");
    expect(h.running).toHaveBeenLastCalledWith(0);
  });
});

describe("undo", () => {
  it("takes the finished image away in one step and never shows the placeholder", async () => {
    open();
    h.type("typed ");
    h.paste([png()]);
    await started(1);
    await finish(0);
    undo(h.view);
    expect(h.text()).toBe("typed ");
    redo(h.view);
    expect(h.text()).toBe("typed ![shot](/media/0.png)");
    undo(h.view);
    undo(h.view);
    expect(h.text()).toBe("");
  });

  it("keeps the image when the author types right after it and undoes that", async () => {
    open();
    h.paste([png()]);
    await started(1);
    await finish(0);
    h.type(" and");
    undo(h.view);
    expect(h.text()).toBe("![shot](/media/0.png)");
  });

  it("during an upload undoes the author's text and leaves the placeholder", async () => {
    open();
    h.type("typed ");
    h.paste([png()]);
    await started(1);
    undo(h.view);
    expect(h.text()).toMatch(PLACEHOLDER);
    expect(h.text()).not.toContain("typed");
    await finish(0);
    expect(h.text()).toBe("![shot](/media/0.png)");
  });

  it("does not bring back the placeholder of a failed upload", async () => {
    open();
    h.type("typed ");
    h.paste([png()]);
    await started(1);
    await fail(0);
    expect(h.text()).toBe("typed ");
    undo(h.view);
    expect(h.text()).toBe("");
    redo(h.view);
    expect(h.text()).toBe("typed ");
  });
});

describe("a photo", () => {
  const photo = () => file("photo.png", "image/png", new Uint8Array([0xff, 0xd8, 0xff, 0xe1]));

  it("is not uploaded when its hidden data cannot be removed", async () => {
    open("text");
    vi.stubGlobal("createImageBitmap", () => Promise.reject(new Error("broken")));
    h.paste([photo()]);
    await vi.waitFor(() => expect(h.errors).toHaveBeenCalled());
    vi.unstubAllGlobals();
    expect(h.errors.mock.calls[0]![0]).toContain('"photo.png" was not uploaded because its hidden data');
    expect(h.uploads).toHaveLength(0);
    expect(h.text()).toBe("text");
    expect(h.running).toHaveBeenLastCalledWith(0);
  });
});

describe("files that never reach the server", () => {
  const reported = () => vi.waitFor(() => expect(h.errors).toHaveBeenCalled());

  it("a file that cannot be read has its own reason", async () => {
    open("text");
    const gone = png("gone.png");
    const unreadable = { arrayBuffer: () => Promise.reject(new DOMException("gone", "NotReadableError")) };
    vi.spyOn(gone, "slice").mockReturnValue(unreadable as unknown as Blob);
    h.send("paste", { clipboardData: { files: [gone], getData: () => "" } });
    await reported();
    expect(h.errors.mock.calls[0]![0]).toContain('"gone.png" was not uploaded because the file could not be read');
    expect(h.uploads).toHaveLength(0);
    expect(h.text()).toBe("text");
  });

  it("a file over the limit is refused with the sentence of the server", async () => {
    open("text");
    const signature = await png().slice(0, 8).arrayBuffer();
    h.paste([new File([signature, new Uint8Array(10 * 1024 * 1024)], "big.png", { type: "image/png" })]);
    await reported();
    expect(h.errors.mock.calls).toEqual([['"big.png" is too large. An image can be up to 10 MB.']]);
    expect(h.uploads).toHaveLength(0);
  });
});

describe("many photos", () => {
  const photo = (name: string) => file(name, "image/jpeg", new Uint8Array([0xff, 0xd8, 0xff, 0xe1]));

  it("are drawn one at a time, also after one that fails", async () => {
    open();
    const drawing: { reject: (error: Error) => void }[] = [];
    vi.stubGlobal("createImageBitmap", () => new Promise((_, reject) => drawing.push({ reject })));
    h.paste([photo("a.jpg"), photo("b.jpg")]);
    h.paste([photo("c.jpg")]);
    for (const count of [1, 2, 3]) {
      await vi.waitFor(() => expect(drawing).toHaveLength(count));
      await settled();
      await settled();
      expect(drawing).toHaveLength(count);
      drawing[count - 1]!.reject(new Error("broken"));
    }
    await vi.waitFor(() => expect(h.running).toHaveBeenLastCalledWith(0));
    vi.unstubAllGlobals();
    expect(h.errors).toHaveBeenCalledTimes(3);
  });
});

it("the count comes back down when something unexpected fails", async () => {
  open();
  h.paste([png()]);
  await started(1);
  vi.spyOn(h.view, "dispatch").mockImplementation(() => {
    throw new Error("unexpected");
  });
  await finish(0);
  expect(h.running.mock.calls).toEqual([[1], [0]]);
  expect(h.errors.mock.calls).toEqual([['"shot.png" was not uploaded. Add it again.']]);
});

describe("dropping files", () => {
  const drop = (files: File[], text = "") => {
    vi.spyOn(h.view, "posAtCoords").mockReturnValue(3 as never);
    return h.send("drop", { dataTransfer: transfer(files, text), clientX: 1, clientY: 1 });
  };

  it("uploads an image where it lands", async () => {
    open("one two");
    expect(drop([png()])).toBe(true);
    await started(1);
    await finish(0);
    expect(h.text()).toBe("one![shot](/media/0.png) two");
  });

  it("refuses another file with a reason and keeps the page", () => {
    open("one two");
    expect(drop([file("notes.pdf", "application/pdf"), file("notes.txt", "text/plain")])).toBe(true);
    expect(h.text()).toBe("one two");
    expect(h.errors.mock.calls).toEqual([["Only images can be added here: PNG, JPEG, GIF, WebP or AVIF."]]);
  });

  it("uploads the images of a mixed drop and says that the rest was left out", async () => {
    open("one two");
    drop([file("notes.pdf", "application/pdf"), png()]);
    await started(1);
    expect(h.errors).toHaveBeenCalledTimes(1);
    expect(h.uploads.map((u) => u.file.name)).toEqual(["shot.png"]);
  });

  it("leaves dragged text to the editor", () => {
    open("one two");
    drop([], "moved");
    expect(h.text()).toBe("onemoved two");
    expect(h.errors).not.toHaveBeenCalled();
  });

  it("accepts files while they are dragged over the text", () => {
    open();
    // Until the drop, the browser only says that there are files.
    expect(h.send("dragover", { dataTransfer: { types: ["Files"], files: [] } })).toBe(true);
    expect(h.send("dragover", { dataTransfer: { types: ["text/plain"], files: [] } })).toBe(false);
  });
});

describe("closing the editor during an upload", () => {
  it.each(["finishes", "fails"])("changes and reports nothing when the upload %s", async (outcome) => {
    open("text");
    h.paste([png()]);
    await started(1);
    h.editor.destroy();
    h.changes.mockClear();
    h.running.mockClear();
    const dispatch = vi.spyOn(h.view, "dispatch");
    if (outcome === "finishes") await finish(0);
    else await fail(0, 500);
    expect(dispatch).not.toHaveBeenCalled();
    for (const callback of [h.changes, h.running, h.errors]) expect(callback).not.toHaveBeenCalled();
  });

  it("draws no more photos", async () => {
    open();
    const photo = () => file("a.jpg", "image/jpeg", new Uint8Array([0xff, 0xd8, 0xff, 0xe1]));
    const reject: ((error: Error) => void)[] = [];
    vi.stubGlobal("createImageBitmap", () => new Promise((_, no) => reject.push(no)));
    h.paste([photo(), photo()]);
    await vi.waitFor(() => expect(reject).toHaveLength(1));
    h.editor.destroy();
    reject[0]!(new Error("broken"));
    for (let i = 0; i < 5; i += 1) await settled();
    vi.unstubAllGlobals();
    expect(reject).toHaveLength(1);
  });

  it("does not start an upload that was still being prepared", async () => {
    open("text");
    h.paste([png()]);
    h.editor.destroy();
    await settled();
    await settled();
    expect(h.uploads).toHaveLength(0);
  });
});
