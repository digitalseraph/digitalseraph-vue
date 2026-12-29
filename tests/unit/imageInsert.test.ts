import { describe, expect, it } from "vitest";
import { altText, hasUploadPlaceholder, imageFiles, imageMarkdown, occurrences, pastedImages, uploadAddress, uploadPlaceholder } from "~/utils/admin/imageInsert";

const file = (name: string, type: string) => new File(["x"], name, { type });
const png = file("shot.png", "image/png");
const pdf = file("notes.pdf", "application/pdf");

function transfer(files: File[], text = ""): DataTransfer {
  const data = new DataTransfer();
  for (const f of files) data.items.add(f);
  if (text) data.setData("text/plain", text);
  return data;
}

describe("imageFiles", () => {
  it("imageFiles keeps only images", () => {
    expect(imageFiles(transfer([pdf, png])).map((f) => f.name)).toEqual(["shot.png"]);
  });

  it("is empty for text and for no data", () => {
    expect(imageFiles(transfer([], "hello"))).toEqual([]);
    expect(imageFiles(null)).toEqual([]);
  });
});

describe("pastedImages", () => {
  const names = (data: DataTransfer | null) => pastedImages(data).map((f) => f.name);

  it("takes a copied image", () => {
    expect(names(transfer([png]))).toEqual(["shot.png"]);
  });

  // A word processor or a spreadsheet adds a picture of the copied text.
  it("leaves the image out when real text comes with it", () => {
    expect(names(transfer([png], "A paragraph from a document"))).toEqual([]);
  });

  // A file manager adds the name or the path of the copied file.
  it.each(["shot.png", "/home/me/shot.png", "C:\\Pictures\\shot.png", "file:///home/me/shot.png\r\n", " \n"])(
    "takes the image when the text is only its name: %j",
    (text) => {
      expect(names(transfer([png], text))).toEqual(["shot.png"]);
    },
  );

  it("knows an encoded file address", () => {
    expect(names(transfer([file("my shot.png", "image/png")], "file:///home/me/my%20shot.png"))).toEqual(["my shot.png"]);
  });

  it("is empty without data", () => {
    expect(names(null)).toEqual([]);
  });
});

describe("altText", () => {
  it.each([
    ["shot.png", "shot"],
    ["photo.v2.JPG", "photo.v2"],
    ["no extension", "no extension"],
    ["line\nbreak\ttab.png", "line break tab"],
    [".png", "image"],
  ])("%j gives %j", (name, alt) => {
    expect(altText(name)).toBe(alt);
  });
});

describe("imageMarkdown", () => {
  it("imageMarkdown escapes brackets in the alt text", () => {
    expect(imageMarkdown("a [b] c", "/media/x.png")).toBe("![a \\[b\\] c](/media/x.png)");
  });

  it("escapes a backslash, so it cannot undo another escape", () => {
    expect(imageMarkdown("a\\]", "/media/x.png")).toBe("![a\\\\\\]](/media/x.png)");
  });

  it("leaves an ordinary name as it is", () => {
    expect(imageMarkdown("IMG_2031 (1) - copy", "/media/x.png")).toBe("![IMG_2031 (1) - copy](/media/x.png)");
  });
});

describe("uploadPlaceholder", () => {
  it("names the file and carries the id", () => {
    expect(uploadPlaceholder("shot.png", "a1")).toBe("![Uploading shot.png](#upload-a1)");
  });

  it("stays on one line and closed for any name", () => {
    expect(uploadPlaceholder("a]\n(b", "a1")).toBe("![Uploading a\\] (b](#upload-a1)");
  });
});

describe("occurrences", () => {
  it("finds every copy", () => {
    expect(occurrences("a [x] b [x]", "[x]")).toEqual([{ from: 2, to: 5 }, { from: 8, to: 11 }]);
    expect(occurrences("a", "[x]")).toEqual([]);
  });
});

describe("hasUploadPlaceholder", () => {
  const id = "0f3c9a1b";

  it.each([
    uploadPlaceholder("a [b].png", id),
    `[x](${uploadAddress(id)})`,
    `![a [cat] b](${uploadAddress(id)})`,
    // The author deleted the last bracket: the address is still there and would be published.
    `![x](${uploadAddress(id)}`,
    `![x](${uploadAddress(id)} "title")`,
  ])("finds the placeholder in %s", (placeholder) => {
    expect(hasUploadPlaceholder(`Text ${placeholder} more`)).toBe(true);
    expect(hasUploadPlaceholder(placeholder)).toBe(true);
  });

  it.each([
    "![shot](/media/a.png) [up](#uploads) #upload-1",
    "[below](#upload-your-files)",
    "[below](#upload-deadbeef-notes)",
    "[below](#upload-0f3c9a1b2)",
    "",
  ])("is false for %j", (text) => {
    expect(hasUploadPlaceholder(text)).toBe(false);
  });
});
