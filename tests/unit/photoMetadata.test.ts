import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withoutPhotoMetadata } from "~/utils/admin/photoMetadata";

// happy-dom decodes and draws nothing, so the steps are answered here. A real browser with a real photo
// is checked in tests/e2e/admin/photoMetadata.spec.ts.
const JPEG_START = [0xff, 0xd8, 0xff, 0xe1];
const jpeg = (name = "photo.jpg", type = "image/jpeg") => new File([new Uint8Array([...JPEG_START, 1, 2, 3])], name, { type });

const bitmap = { width: 30, height: 40, close: vi.fn() };
const draw = vi.fn();
const decode = vi.fn<(source: Blob, options?: ImageBitmapOptions) => Promise<typeof bitmap>>();
let exported: { type?: string; quality?: number; size: [number, number] };
let output: Blob | null;

beforeEach(() => {
  vi.clearAllMocks();
  output = new Blob(["clean"], { type: "image/jpeg" });
  decode.mockResolvedValue(bitmap);
  vi.stubGlobal("createImageBitmap", decode);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: draw } as unknown as null);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (this: HTMLCanvasElement, done, type, quality) {
    exported = { type, quality, size: [this.width, this.height] };
    done(output);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("withoutPhotoMetadata", () => {
  it("draws a JPEG again, turned the way its orientation says", async () => {
    const result = await withoutPhotoMetadata(jpeg());
    expect(await result.text()).toBe("clean");
    expect([result.name, result.type]).toEqual(["photo.jpg", "image/jpeg"]);
    expect(decode.mock.calls[0]![1]).toEqual({ imageOrientation: "from-image" });
    expect(draw).toHaveBeenCalledWith(bitmap, 0, 0);
    expect(exported).toEqual({ type: "image/jpeg", quality: 0.9, size: [30, 40] });
    expect(bitmap.close).toHaveBeenCalled();
  });

  it.each([["shot.png", "image/png"], ["photo", ""], ["photo.svg", "image/svg+xml"]])(
    "knows a JPEG by its bytes when it is called %s with type %j",
    async (name, type) => {
      expect(await (await withoutPhotoMetadata(jpeg(name, type))).text()).toBe("clean");
      expect(decode.mock.calls[0]![0].type).toBe("image/jpeg");
    },
  );

  it("passes any other image on unchanged, whatever its name", async () => {
    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "photo.jpg", { type: "image/jpeg" });
    expect(await withoutPhotoMetadata(png)).toBe(png);
    const empty = new File([], "empty.png", { type: "image/png" });
    expect(await withoutPhotoMetadata(empty)).toBe(empty);
    expect(decode).not.toHaveBeenCalled();
  });

  // Never the original: it may say where the photo was taken.
  it("fails when the photo cannot be decoded", async () => {
    decode.mockRejectedValue(new Error("broken"));
    await expect(withoutPhotoMetadata(jpeg())).rejects.toThrow("broken");
  });

  it("fails when there is no canvas to draw on", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    await expect(withoutPhotoMetadata(jpeg())).rejects.toThrow();
    expect(bitmap.close).toHaveBeenCalled();
  });

  it("fails when the canvas exports nothing, or something else", async () => {
    output = null;
    await expect(withoutPhotoMetadata(jpeg())).rejects.toThrow();
    output = new Blob(["x"], { type: "image/png" });
    await expect(withoutPhotoMetadata(jpeg())).rejects.toThrow();
  });
});
