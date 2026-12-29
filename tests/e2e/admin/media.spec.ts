import { readFileSync } from "node:fs";
import { test, expect, type APIResponse } from "@playwright/test";
import { MEDIA_CACHE_CONTROL } from "../../../server/utils/media";
import { signIn } from "./session";

const pixel = readFileSync("tests/e2e/fixtures/pixel.png");
let csrf: string;

test.beforeEach(async ({ baseURL, context }) => {
  ({ csrf } = await signIn(context, baseURL!));
});

const upload = (request: { post: (url: string, o: object) => Promise<APIResponse> }, data: Buffer, origin: string, type: string) =>
  request.post("/api/admin/media", { data, headers: { "x-csrf-token": csrf, origin, "content-type": type } });

test("uploads pixel.png and serves it back", async ({ context, baseURL, page, playwright }) => {
  const res = await upload(context.request, pixel, baseURL!, "image/png");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toBe("private, no-store");
  const { key, url } = (await res.json()) as { key: string; url: string };
  expect(url).toBe(`/media/${key}`);

  // A visitor with no cookies: images are public once uploaded.
  const visitor = await playwright.request.newContext({ baseURL: baseURL! });
  const served = await visitor.get(url);
  expect(served.status()).toBe(200);
  expect(served.headers()["cache-control"]).toBe(MEDIA_CACHE_CONTROL);
  expect(served.headers()["content-type"]).toBe("image/png");
  expect(served.headers()["x-content-type-options"]).toBe("nosniff");
  expect(Buffer.from(await served.body())).toEqual(pixel);
  await visitor.dispose();

  // The browser decodes it, so the fixture is a real image.
  await page.goto(url);
  expect(await page.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);
});

test("an svg upload is 415 and is not served", async ({ context, baseURL }) => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  const res = await upload(context.request, svg, baseURL!, "image/svg+xml");
  expect(res.status()).toBe(415);
  expect(res.headers()["cache-control"]).toBe("private, no-store");
  expect(res.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  expect((await context.request.get("/media/00000000000000000000000000000000.svg")).status()).toBe(404);
});

test("an upload without the CSRF token is 403", async ({ context }) => {
  expect((await context.request.post("/api/admin/media", { data: pixel })).status()).toBe(403);
});
