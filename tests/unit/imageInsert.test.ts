import { describe, expect, it } from "vitest";
import { altText, hasUploadPlaceholder, imageFiles, imageMarkdown, pastedImages, placeholderRanges, uploadPlaceholder } from "~/utils/admin/imageInsert";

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

describe("placeholderRanges", () => {
  const found = (text: string, id = "a1") => placeholderRanges(text, id).map(({ from, to }) => text.slice(from, to));

  it("finds the placeholder with this id only", () => {
    const mine = uploadPlaceholder("a [b]\\.png", "a1");
    expect(found(`x ${uploadPlaceholder("c.png", "a12")} ${mine} y`)).toEqual([mine]);
    expect(found("no placeholder")).toEqual([]);
  });

  it("finds it with a new name, and in every copy", () => {
    expect(found("![My cat](#upload-a1)\n![](#upload-a1)")).toEqual(["![My cat](#upload-a1)", "![](#upload-a1)"]);
  });

  it("does not take text in front of it that starts like an image", () => {
    const mine = uploadPlaceholder("b.png", "a1");
    expect(found(`![unfinished ${mine}`)).toEqual([mine]);
  });
});

describe("hasUploadPlaceholder", () => {
  it("finds a placeholder, and one whose name the author edited", () => {
    expect(hasUploadPlaceholder(`Text ${uploadPlaceholder("a [b].png", "0f3c-1")} more`)).toBe(true);
    expect(hasUploadPlaceholder("[x](#upload-0f3c)")).toBe(true);
  });

  it("is false for other text, images and links", () => {
    expect(hasUploadPlaceholder("![shot](/media/a.png) [up](#uploads) #upload-1")).toBe(false);
  });
});
