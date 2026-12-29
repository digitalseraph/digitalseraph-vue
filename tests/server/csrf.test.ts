// @vitest-environment node
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { createEvent } from "h3";
import { describe, expect, it } from "vitest";
import type { AdminSession } from "../../server/utils/adminSession";
import { checkCsrf, isSafeMethod } from "../../server/utils/csrf";

const session: AdminSession = { userId: 1, login: "me", csrf: "token-abc", createdAt: Date.now() };

function eventFor(method: string, headers: Record<string, string> = {}) {
  const req = new IncomingMessage(new Socket());
  req.method = method;
  req.url = "/api/admin/items";
  req.headers = { host: "digitalseraph.com", "x-forwarded-proto": "https", ...headers };
  return createEvent(req, new ServerResponse(req));
}

describe("csrf", () => {
  it("isSafeMethod is GET and HEAD only", () => {
    expect(isSafeMethod("GET")).toBe(true);
    expect(isSafeMethod("HEAD")).toBe(true);
    expect(isSafeMethod("POST")).toBe(false);
    expect(isSafeMethod("DELETE")).toBe(false);
  });

  it("allows GET without a token", () => {
    expect(checkCsrf(eventFor("GET"), session)).toBe(true);
  });

  it("refuses POST without Origin", () => {
    expect(checkCsrf(eventFor("POST", { "x-csrf-token": "token-abc" }), session)).toBe(false);
  });

  it("refuses POST from another origin", () => {
    const event = eventFor("POST", { origin: "https://evil.example", "x-csrf-token": "token-abc" });
    expect(checkCsrf(event, session)).toBe(false);
  });

  // Not covered by e2e: wrangler dev's proxy rewrites an Origin with its own host to the request's scheme.
  it("refuses POST from the same host over http", () => {
    const event = eventFor("POST", { origin: "http://digitalseraph.com", "x-csrf-token": "token-abc" });
    expect(checkCsrf(event, session)).toBe(false);
  });

  it("refuses a wrong token", () => {
    const event = eventFor("POST", { origin: "https://digitalseraph.com", "x-csrf-token": "token-abd" });
    expect(checkCsrf(event, session)).toBe(false);
  });

  it("refuses a token of another length and a missing token", () => {
    expect(checkCsrf(eventFor("POST", { origin: "https://digitalseraph.com", "x-csrf-token": "short" }), session)).toBe(false);
    expect(checkCsrf(eventFor("POST", { origin: "https://digitalseraph.com" }), session)).toBe(false);
  });

  it("accepts same origin with the session token", () => {
    const event = eventFor("POST", { origin: "https://digitalseraph.com", "x-csrf-token": "token-abc" });
    expect(checkCsrf(event, session)).toBe(true);
  });
});
