// @vitest-environment node
import { describe, expect, it } from "vitest";
import { requestOrigin } from "../../server/utils/requestOrigin";
import { adminEvent } from "./adminEvent";

describe("requestOrigin", () => {
  it("is https in production without an x-forwarded-proto header", () => {
    expect(requestOrigin(adminEvent("/admin").event)).toBe("https://digitalseraph.com");
  });

  it("keeps http and the port under wrangler dev", () => {
    expect(requestOrigin(adminEvent("/admin", { origin: "http://localhost:3412" }).event)).toBe("http://localhost:3412");
  });

  it("ignores forwarded headers when the Worker request is known", () => {
    const headers = { "x-forwarded-proto": "https", "x-forwarded-host": "evil.example", host: "evil.example" };
    const { event } = adminEvent("/admin", { origin: "http://127.0.0.1:3000", headers });
    expect(requestOrigin(event)).toBe("http://127.0.0.1:3000");
  });

  it("falls back to the event's own URL outside the Worker", () => {
    const { event } = adminEvent("/admin", { headers: { host: "localhost:3000" } });
    event.context.cloudflare = undefined as never;
    expect(requestOrigin(event)).toBe("http://localhost:3000");
  });
});
