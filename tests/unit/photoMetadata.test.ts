import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_UPLOAD_BYTES } from "#shared/images";
import { withoutPhotoMetadata } from "~/utils/admin/photoMetadata";
import { imageFile } from "./imageFixtures";

// happy-dom decodes and draws nothing, so the steps are answered here. A real browser with a real photo
// is checked in tests/e2e/admin/photoMetadata.spec.ts.
const JPEG_START = [0xff, 0xd8, 0xff, 0xe1];
const jpeg = (name = "photo.jpg", type = "image/jpeg") => new File([new Uint8Array([...JPEG_START, 1, 2, 3])], name, { type });

const sized = (width: number, height: number) => ({ width, height, close: vi.fn() });
const bitmap = sized(30, 40);
const draw = vi.fn();
let context: { drawImage: typeof draw; imageSmoothingQuality?: string };
const decode = vi.fn<(source: Blob, options?: ImageBitmapOptions) => Promise<typeof bitmap>>();
let exported: { type?: string; quality?: number; size: [number, number] };
let output: Blob | null;

beforeEach(() => {
  vi.clearAllMocks();
  output = new Blob(["clean"], { type: "image/jpeg" });
  context = { drawImage: draw };
  decode.mockResolvedValue(bitmap);
  vi.stubGlobal("createImageBitmap", decode);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as unknown as null);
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
    expect(draw).toHaveBeenCalledWith(bitmap, 0, 0, 30, 40);
    expect(exported).toEqual({ type: "image/jpeg", quality: 0.9, size: [30, 40] });
    expect(bitmap.close).toHaveBeenCalled();
  });

  // The browser hands over a photo with an orientation as it is seen: 4000 x 3000 stored pixels, turned.
  it.each([
    ["wide", [4000, 3000], [2400, 1800]],
    ["tall", [3000, 9000], [800, 2400]],
    ["turned", [3000, 4000], [1800, 2400]],
    ["very narrow", [1, 9000], [1, 2400]],
    ["just too large", [2401, 2401], [2400, 2400]],
    ["exactly as large as allowed", [2400, 1000], [2400, 1000]],
    ["small", [3, 2], [3, 2]],
  ] as const)("draws a photo that is %s at a size for a page, and never larger", async (_name, [width, height], size) => {
    const photo = sized(width, height);
    decode.mockResolvedValue(photo);
    await withoutPhotoMetadata(jpeg());
    expect(exported.size).toEqual(size);
    expect(draw).toHaveBeenCalledWith(photo, 0, 0, ...size);
    expect(context.imageSmoothingQuality).toBe("high");
  });

  it.each([["shot.png", "image/png"], ["photo", ""], ["photo.svg", "image/svg+xml"]])(
    "knows a JPEG by its bytes when it is called %s with type %j",
    async (name, type) => {
      expect(await (await withoutPhotoMetadata(jpeg(name, type))).text()).toBe("clean");
      expect(decode.mock.calls[0]![0].type).toBe("image/jpeg");
    },
  );

  it.each([["fake.png", "GIF87"], ["empty.png", ""], ["drawing.svg", "<svg></svg>"], ["photo.heic", "\0\0\0\x18ftypheic"]])(
    "refuses %s, which is not a supported image",
    async (name, content) => {
      await expect(withoutPhotoMetadata(new File([content], name, { type: "image/png" }))).rejects.toMatchObject({ reason: "unsupported" });
    },
  );

  it("sends the bytes it checked, with the type they have", async () => {
    const gif = new File([imageFile("animated.gif")], "a.png", { type: "image/png" });
    const result = await withoutPhotoMetadata(gif);
    expect(result).not.toBe(gif);
    expect([result.name, result.type]).toEqual(["a.png", "image/gif"]);
    expect(new Uint8Array(await result.arrayBuffer())).toEqual(imageFile("animated.gif"));
  });

  it("refuses a large file before reading all of it, but not a large photo", async () => {
    const large = (start: Uint8Array) => new File([start, new Uint8Array(MAX_UPLOAD_BYTES)], "large");
    const png = large(imageFile("photo.png"));
    const read = vi.spyOn(png, "arrayBuffer");
    await expect(withoutPhotoMetadata(png)).rejects.toMatchObject({ reason: "tooLarge" });
    expect(read).not.toHaveBeenCalled();
    expect(await (await withoutPhotoMetadata(large(new Uint8Array(JPEG_START)))).text()).toBe("clean");
  });

  it("refuses a photo that is still too large after it was drawn again", async () => {
    output = new Blob([new Uint8Array(MAX_UPLOAD_BYTES + 1)], { type: "image/jpeg" });
    await expect(withoutPhotoMetadata(jpeg())).rejects.toMatchObject({ reason: "tooLarge" });
    output = new Blob([new Uint8Array(MAX_UPLOAD_BYTES)], { type: "image/jpeg" });
    expect((await withoutPhotoMetadata(jpeg())).size).toBe(MAX_UPLOAD_BYTES);
  });

  it("says when the file cannot be read", async () => {
    const gone = jpeg();
    vi.spyOn(gone, "slice").mockReturnValue({ arrayBuffer: () => Promise.reject(new DOMException("gone", "NotReadableError")) } as unknown as Blob);
    await expect(withoutPhotoMetadata(gone)).rejects.toMatchObject({ reason: "unreadable" });
  });

  // Never the original: it may say where the photo was taken.
  it("fails when the photo cannot be decoded", async () => {
    decode.mockRejectedValue(new Error("broken"));
    await expect(withoutPhotoMetadata(jpeg())).rejects.toMatchObject({ reason: "photo" });
  });

  it("fails when there is no canvas to draw on", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    await expect(withoutPhotoMetadata(jpeg())).rejects.toMatchObject({ reason: "photo" });
    expect(bitmap.close).toHaveBeenCalled();
  });

  it("fails when the canvas exports nothing, or something else", async () => {
    output = null;
    await expect(withoutPhotoMetadata(jpeg())).rejects.toMatchObject({ reason: "photo" });
    output = new Blob(["x"], { type: "image/png" });
    await expect(withoutPhotoMetadata(jpeg())).rejects.toMatchObject({ reason: "photo" });
  });
});
