import type { R2Bucket } from "@cloudflare/workers-types";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

/** An in-memory R2 bucket bound as MEDIA; call `dispose()` when done. */
export async function createTestR2(): Promise<{ bucket: R2Bucket; dispose(): Promise<void> }> {
  const mf = new Miniflare(convertV4MiniflareOptions({ modules: true, script: "export default {}", r2Buckets: ["MEDIA"] }));
  const bucket = (await mf.getR2Bucket("MEDIA")) as unknown as R2Bucket;
  return { bucket, dispose: () => mf.dispose() };
}
