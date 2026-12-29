// @vitest-environment nuxt
import { redo, undo } from "@codemirror/commands";
import { afterEach, describe, expect, it, vi } from "vitest";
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

  it("does not start an upload that was still being prepared", async () => {
    open("text");
    h.paste([png()]);
    h.editor.destroy();
    await settled();
    await settled();
    expect(h.uploads).toHaveLength(0);
  });
});
