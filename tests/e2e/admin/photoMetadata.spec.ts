import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import ts from "typescript";
import { phonePhoto, segmentMarkers, shownColours, storedSize } from "./photo";
import { signIn } from "./session";

const EXIF = 0xe1;

test.beforeEach(async ({ context }) => {
  await context.route((url) => url.hostname !== "localhost", (route) => route.abort());
});

// The module's own source runs in the page, because no admin page mounts the editor yet.
test("a photo is uploaded upright and without the place it was taken", async ({ page, context, baseURL }) => {
  const { csrf } = await signIn(context, baseURL!);
  await page.goto("/admin");
  const photo = await phonePhoto(page);
  expect(segmentMarkers(photo)).toContain(EXIF);
  expect(storedSize(photo)).toEqual({ width: 80, height: 40 });

  const { outputText } = ts.transpileModule(readFileSync("app/utils/admin/photoMetadata.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const url = await page.evaluate(
    async ({ source, bytes, token }) => {
      const exports = {} as typeof import("../../../app/utils/admin/photoMetadata");
      new Function("exports", source)(exports);
      const clean = await exports.withoutPhotoMetadata(new File([new Uint8Array(bytes)], "photo.jpg", { type: "image/jpeg" }));
      const answer = await fetch("/api/admin/media", { method: "POST", body: clean, headers: { "x-csrf-token": token } });
      return ((await answer.json()) as { url: string }).url;
    },
    { source: outputText, bytes: [...photo], token: csrf },
  );

  const served = await (await context.request.get(url)).body();
  expect(segmentMarkers(served)).not.toContain(EXIF);
  expect(served.includes("Exif")).toBe(false);
  // Without EXIF nothing turns the picture any more, so the pixels themselves are upright now.
  expect(storedSize(served)).toEqual({ width: 40, height: 80 });
  expect(await shownColours(page, served)).toEqual({ top: "red", bottom: "blue" });
});
