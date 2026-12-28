// @vitest-environment node
import type { R2Bucket } from "@cloudflare/workers-types";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import uploadRoute from "../../server/api/admin/media.post";
import serveRoute from "../../server/routes/media/[key].get";
import { MAX_UPLOAD_BYTES, MEDIA_CACHE_CONTROL } from "../../server/utils/media";
import { adminEvent } from "./adminEvent";
import { createTestR2 } from "./testR2";

const PNG_HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const png = (size = 32) => Buffer.from(Uint8Array.from({ length: size }, (_, i) => PNG_HEAD[i] ?? i));
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');

let bucket: R2Bucket;
let dispose: () => Promise<void>;
beforeAll(async () => ({ bucket, dispose } = await createTestR2()));
afterAll(() => dispose());
beforeEach(async () => {
  vi.restoreAllMocks();
  for (const { key } of (await bucket.list()).objects) await bucket.delete(key);
});

const env = () => ({ MEDIA: bucket }) as never;

async function upload(body: Buffer, headers: Record<string, string> = {}, bucketEnv = env()) {
  const { event } = adminEvent("/api/admin/media", { method: "POST", headers, env: bucketEnv });
  event._requestBody = body;
  return uploadRoute(event);
}

const stored = async () => (await bucket.list()).objects.length;

async function rejection(promise: Promise<unknown>) {
  return promise.then(
    () => ({ statusCode: 200 }),
    (error: { statusCode: number; statusMessage: string }) => error,
  );
}

describe("POST /api/admin/media", () => {
  it("stores a png and serves it with immutable cache-control", async () => {
    const bytes = png();
    const result = await upload(bytes, { "content-type": "image/png" });
    expect(result.url).toBe(`/media/${result.key}`);
    expect(result.key).toMatch(/^[a-f0-9]{32}\.png$/);

    const { event } = adminEvent(result.url, { env: env() });
    event.context.params = { key: result.key };
    const res = (await serveRoute(event)) as Response;
    expect(res.headers.get("cache-control")).toBe(MEDIA_CACHE_CONTROL);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("etag")).toBeTruthy();
    expect(Buffer.from(await res.arrayBuffer())).toEqual(bytes);
  });

  it("stores identical files once", async () => {
    const first = await upload(png());
    const second = await upload(png());
    expect(second.key).toBe(first.key);
    expect(await stored()).toBe(1);
  });

  it("stores and serves the sniffed type when the claimed Content-Type differs", async () => {
    const { key } = await upload(png(), { "content-type": "text/html" });
    expect(key).toMatch(/\.png$/);
    const object = await bucket.get(key);
    expect(object?.httpMetadata?.contentType).toBe("image/png");
  });

  it("415 for svg and nothing is stored", async () => {
    const error = await rejection(upload(SVG, { "content-type": "image/svg+xml" }));
    expect(error.statusCode).toBe(415);
    expect(await stored()).toBe(0);
  });

  it("415 for an unknown type and nothing is stored", async () => {
    expect((await rejection(upload(Buffer.from("hello")))).statusCode).toBe(415);
    expect(await stored()).toBe(0);
  });

  it("413 for 10 MiB plus one byte and nothing is stored", async () => {
    const error = await rejection(upload(png(MAX_UPLOAD_BYTES + 1)));
    expect(error.statusCode).toBe(413);
    expect(await stored()).toBe(0);
  });

  it("accepts exactly 10 MiB", async () => {
    await upload(png(MAX_UPLOAD_BYTES));
    expect(await stored()).toBe(1);
  });

  it("413 on a declared content-length over the limit, before reading", async () => {
    const error = await rejection(upload(png(), { "content-length": String(MAX_UPLOAD_BYTES + 1) }));
    expect(error.statusCode).toBe(413);
    expect(await stored()).toBe(0);
  });

  it.each([{ "content-length": "10" }, { "content-length": "not-a-number" }, {}])(
    "limits by the bytes read when content-length is %j",
    async (headers) => {
      const error = await rejection(upload(png(MAX_UPLOAD_BYTES + 1), headers));
      expect(error.statusCode).toBe(413);
      expect(await stored()).toBe(0);
    },
  );

  it("413 for an empty body", async () => {
    expect((await rejection(upload(Buffer.alloc(0)))).statusCode).toBe(413);
    expect(await stored()).toBe(0);
  });

  it("500 without leaking internals when the MEDIA binding is missing", async () => {
    const error = await rejection(upload(png(), {}, {} as never));
    expect(error).toMatchObject({ statusCode: 500, statusMessage: "R2 binding MEDIA is missing" });
  });
});

describe("GET /media/:key", () => {
  it.each(["../x.png", "ABC.png", "x.svg"])("GET /media/%s is 404 without an R2 call", async (key) => {
    const get = vi.spyOn(bucket, "get");
    const { event } = adminEvent(`/media/${key}`);
    event.context.params = { key };
    expect((await rejection(Promise.resolve(serveRoute(event)))).statusCode).toBe(404);
    expect(get).not.toHaveBeenCalled();
  });

  it("404 for a well-formed key that is not stored", async () => {
    const key = `${"a".repeat(32)}.png`;
    const { event } = adminEvent(`/media/${key}`, { env: env() });
    event.context.params = { key };
    expect((await rejection(Promise.resolve(serveRoute(event)))).statusCode).toBe(404);
  });
});
