import { readFileSync } from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import { pageModule } from "./pageModule";
import { phonePhoto, segmentMarkers, shownColours, storedSize } from "./photo";
import { signIn } from "./session";

type Metadata = typeof import("../../../app/utils/admin/photoMetadata");
declare global {
  interface Window {
    metadata: Metadata;
  }
}

const EXIF = 0xe1;
/** 12.5 degrees north, as the fractions 12/1 and 30/1 that Exif stores. The images have it next to the word PLANTED. */
const POSITIONS = ["0c000000010000001e00000001000000", "0000000c000000010000001e00000001"];
const fixture = (name: string) => readFileSync(`tests/fixtures/images/${name}`);
const holdsPosition = (image: Buffer) => POSITIONS.some((position) => image.toString("hex").includes(position));

let csrf: string;
test.beforeEach(async ({ context, page, baseURL }) => {
  await context.route((url) => url.hostname !== "localhost", (route) => route.abort());
  ({ csrf } = await signIn(context, baseURL!));
  await page.goto("/admin");
  // The module's own source runs in the page, because no admin page mounts the editor yet.
  await page.evaluate(pageModule("app/utils/admin/photoMetadata.ts", "metadata"));
});

/** Cleans and uploads the image: the address the site serves it from, or why it was refused. */
const upload = (page: Page, image: Buffer) =>
  page.evaluate(
    async ({ bytes, token }) => {
      try {
        const clean = await window.metadata.withoutPhotoMetadata(new File([new Uint8Array(bytes)], "photo"));
        const answer = await fetch("/api/admin/media", { method: "POST", body: clean, headers: { "x-csrf-token": token } });
        return { url: ((await answer.json()) as { url: string }).url };
      } catch (error) {
        return { refused: (error as { reason?: string }).reason ?? String(error) };
      }
    },
    { bytes: [...image], token: csrf },
  );

/** Every frame as Chromium decodes it: its size, how long it is shown and all of its pixels. */
const frames = (page: Page, image: Buffer, type: string) =>
  page.evaluate(
    async ({ bytes, type }) => {
      const decoder = new ImageDecoder({ data: new Uint8Array(bytes), type });
      await decoder.tracks.ready;
      const { frameCount, repetitionCount } = decoder.tracks.selectedTrack!;
      const shown: { size: number[]; duration: number | null; pixels: string }[] = [];
      for (let frameIndex = 0; frameIndex < frameCount; frameIndex += 1) {
        const { image: frame } = await decoder.decode({ frameIndex });
        const canvas = new OffscreenCanvas(frame.displayWidth, frame.displayHeight);
        const context = canvas.getContext("2d")!;
        context.drawImage(frame, 0, 0);
        const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
        shown.push({ size: [canvas.width, canvas.height], duration: frame.duration, pixels: data.join() });
        frame.close();
      }
      return { repetitionCount: String(repetitionCount), shown };
    },
    { bytes: [...image], type },
  );

test("a photo is uploaded upright and without the place it was taken", async ({ page, context }) => {
  const photo = await phonePhoto(page);
  expect(segmentMarkers(photo)).toContain(EXIF);
  expect(storedSize(photo)).toEqual({ width: 80, height: 40 });

  const { url } = await upload(page, photo);
  const served = await (await context.request.get(url!)).body();
  expect(segmentMarkers(served)).not.toContain(EXIF);
  expect(served.includes("Exif")).toBe(false);
  // Without EXIF nothing turns the picture any more, so the pixels themselves are upright now.
  expect(storedSize(served)).toEqual({ width: 40, height: 80 });
  expect(await shownColours(page, served)).toEqual({ top: "red", bottom: "blue" });
});

test("a large photo is uploaded at a size for a page, upright and without hidden data", async ({ page, context }) => {
  const photo = await phonePhoto(page, { width: 4000, height: 3000 });
  expect(storedSize(photo)).toEqual({ width: 4000, height: 3000 });

  const { url } = await upload(page, photo);
  const served = await (await context.request.get(url!)).body();
  expect(storedSize(served)).toEqual({ width: 1800, height: 2400 });
  expect(await shownColours(page, served)).toEqual({ top: "red", bottom: "blue" });
  expect(segmentMarkers(served)).not.toContain(EXIF);
  expect(served.length).toBeLessThan(photo.length);
});

for (const [name, type, count] of [
  ["photo.png", "image/png", 1],
  ["animated.png", "image/png", 4],
  ["photo.webp", "image/webp", 1],
  ["animated.webp", "image/webp", 3],
] as const) {
  test(`${name} keeps every pixel and frame and loses its hidden data`, async ({ page, context }) => {
    const original = fixture(name);
    expect(original.includes("PLANTED")).toBe(true);
    expect(holdsPosition(original)).toBe(true);

    const { url } = await upload(page, original);
    const served = await (await context.request.get(url!)).body();
    expect(served.includes("PLANTED")).toBe(false);
    expect(holdsPosition(served)).toBe(false);

    const before = await frames(page, original, type);
    expect(before.shown).toHaveLength(count);
    // A still in every frame would prove nothing.
    if (count > 1) expect(new Set(before.shown.map(({ pixels }) => pixels)).size).toBeGreaterThan(2);
    expect(await frames(page, served, type)).toEqual(before);
  });
}

for (const name of ["animated.gif", "clean.avif"]) {
  test(`${name} goes up unchanged`, async ({ page, context }) => {
    const { url } = await upload(page, fixture(name));
    expect(await (await context.request.get(url!)).body()).toEqual(fixture(name));
  });
}

for (const [name, reason] of [
  ["commented.gif", "hidden"],
  ["xmp.gif", "hidden"],
  ["hidden.avif", "hidden"],
  ["turned.png", "turned"],
  ["turned.webp", "turned"],
] as const) {
  test(`${name} is refused and nothing is sent`, async ({ page }) => {
    const sent: string[] = [];
    // On a slow machine the page may still be prefetching its own scripts and styles.
    const isAsset = (url: string) => new URL(url).pathname.startsWith("/_nuxt/");
    page.on("request", (request) => { if (!isAsset(request.url())) sent.push(request.url()); });
    expect(await upload(page, fixture(name))).toEqual({ refused: reason });
    expect(sent).toEqual([]);
  });
}
