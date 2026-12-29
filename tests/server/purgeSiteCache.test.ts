// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { PURGE_TIMEOUT_MS, purgeSiteCache } from "../../server/utils/purgeSiteCache";

const env = { CLOUDFLARE_ZONE_ID: "zone123", CLOUDFLARE_PURGE_TOKEN: "tok" };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

afterEach(() => vi.restoreAllMocks());

describe("purgeSiteCache", () => {
  it("posts purge_everything to the zone endpoint with the bearer token", async () => {
    const fetcher = vi.fn(async () => json({ success: true }));
    expect(await purgeSiteCache(env, fetcher as typeof fetch)).toEqual({ ok: true });

    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.cloudflare.com/client/v4/zones/zone123/purge_cache");
    expect(init.method).toBe("POST");
    expect(init.body).toBe('{"purge_everything":true}');
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer tok");
  });

  it("returns not-configured without a zone or token and makes no request", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi.fn();
    for (const partial of [{}, { CLOUDFLARE_ZONE_ID: "zone123" }, { CLOUDFLARE_PURGE_TOKEN: "tok" }]) {
      expect(await purgeSiteCache(partial, fetcher as typeof fetch)).toEqual({
        ok: false,
        reason: "not-configured",
      });
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("returns api-error with the status on a 403", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi.fn(async () => json({ success: false, errors: [{ code: 10000 }] }, 403));
    expect(await purgeSiteCache(env, fetcher as typeof fetch)).toEqual({
      ok: false,
      reason: "api-error",
      status: 403,
    });
  });

  it("returns api-error when the JSON says success: false", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi.fn(async () => json({ success: false, errors: [] }));
    expect(await purgeSiteCache(env, fetcher as typeof fetch)).toEqual({
      ok: false,
      reason: "api-error",
      status: 200,
    });
  });

  it("returns api-error when the request throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi.fn(async () => {
      throw new Error("network down");
    });
    expect(await purgeSiteCache(env, fetcher as typeof fetch)).toEqual({ ok: false, reason: "api-error" });
  });

  it("never logs the token", async () => {
    const secretEnv = { CLOUDFLARE_ZONE_ID: "zone123", CLOUDFLARE_PURGE_TOKEN: "s3cr3t-token" };
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const failures = [
      vi.fn(async () => json({ success: false }, 403)),
      vi.fn(async () => json({ success: false })),
      vi.fn(async () => new Response("not json", { status: 500 })),
      vi.fn(async () => {
        throw new Error("boom");
      }),
    ];
    for (const fetcher of failures) await purgeSiteCache(secretEnv, fetcher as typeof fetch);
    await purgeSiteCache({ CLOUDFLARE_PURGE_TOKEN: "s3cr3t-token" });

    expect(error).toHaveBeenCalled();
    const logged = JSON.stringify(error.mock.calls, (_k, v) => (v instanceof Error ? String(v) : v));
    expect(logged).not.toContain("s3cr3t-token");
  });

  it("gives the request a 10 second timeout signal", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    const fetcher = vi.fn(async () => json({ success: true }));
    await purgeSiteCache(env, fetcher as typeof fetch);
    expect(PURGE_TIMEOUT_MS).toBe(10_000);
    expect(timeout).toHaveBeenCalledWith(PURGE_TIMEOUT_MS);
    const [, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("ends a request that never answers as api-error once the signal aborts", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = (_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(init.signal?.reason)));
    const controller = new AbortController();
    const result = purgeSiteCache(env, fetcher as unknown as typeof fetch, controller.signal);
    controller.abort(new DOMException("timed out", "TimeoutError"));
    expect(await result).toEqual({ ok: false, reason: "api-error" });
  });
});
