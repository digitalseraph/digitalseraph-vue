// @vitest-environment node
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { createEvent } from "h3";
import { describe, expect, it } from "vitest";
import type { AdminConfig } from "../../server/utils/adminConfig";
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
  endAdminSession,
  readAdminSession,
  sealAdminSession,
  startAdminSession,
} from "../../server/utils/adminSession";

const config: AdminConfig = {
  clientId: "id",
  clientSecret: "secret",
  userId: 42,
  moderators: ["a@x.com"],
  sessionSecret: "k".repeat(40),
};
const data = { userId: 42, login: "me", csrf: "csrf-token" };

function eventFor(headers: Record<string, string> = {}) {
  const req = new IncomingMessage(new Socket());
  req.method = "GET";
  req.url = "/admin";
  req.headers = { host: "digitalseraph.com", ...headers };
  const res = new ServerResponse(req);
  return { event: createEvent(req, res), res };
}

const withCookie = (sealed: string) => eventFor({ cookie: `${SESSION_COOKIE}=${sealed}` }).event;
const setCookieOf = (res: ServerResponse) => String(res.getHeader("set-cookie"));

describe("admin session", () => {
  it("round-trips a sealed session", async () => {
    const sealed = await sealAdminSession(config.sessionSecret, data);
    const session = await readAdminSession(withCookie(sealed), config);
    expect(session).toMatchObject(data);
    expect(typeof session?.createdAt).toBe("number");
  });

  it("returns null when there is no cookie", async () => {
    expect(await readAdminSession(eventFor().event, config)).toBeNull();
  });

  it("returns null for a tampered cookie", async () => {
    const sealed = await sealAdminSession(config.sessionSecret, data);
    const tampered = sealed.slice(0, -4) + (sealed.endsWith("AAAA") ? "BBBB" : "AAAA");
    expect(await readAdminSession(withCookie(tampered), config)).toBeNull();
  });

  it("returns null when sealed with another secret", async () => {
    const sealed = await sealAdminSession("z".repeat(40), data);
    expect(await readAdminSession(withCookie(sealed), config)).toBeNull();
  });

  it("returns null after 7 days", async () => {
    const sealed = await sealAdminSession(config.sessionSecret, data, Date.now() - 604_801_000);
    expect(await readAdminSession(withCookie(sealed), config)).toBeNull();
  });

  it("returns null when the user id no longer matches the config", async () => {
    const sealed = await sealAdminSession(config.sessionSecret, data);
    expect(await readAdminSession(withCookie(sealed), { ...config, userId: 43 })).toBeNull();
  });

  it("start sets an HttpOnly Secure SameSite=Lax __Host- cookie with Path=/ and no Domain", async () => {
    const { event, res } = eventFor();
    const session = await startAdminSession(event, config, { id: 42, login: "me" });
    const cookie = setCookieOf(res);
    expect(cookie.startsWith(`${SESSION_COOKIE}=`)).toBe(true);
    expect(cookie).toMatch(/;\s*HttpOnly/i);
    expect(cookie).toMatch(/;\s*Secure/i);
    expect(cookie).toMatch(/;\s*SameSite=Lax/i);
    expect(cookie).toMatch(/;\s*Path=\//i);
    expect(cookie).toMatch(new RegExp(`Max-Age=${SESSION_MAX_AGE_S}`, "i"));
    expect(cookie).not.toMatch(/Domain=/i);
    expect(session).toMatchObject({ userId: 42, login: "me" });
    expect(session.csrf).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("start issues a cookie that reads back with the same csrf", async () => {
    const { event, res } = eventFor();
    const started = await startAdminSession(event, config, { id: 42, login: "me" });
    const sealed = setCookieOf(res).split(";")[0]!.slice(SESSION_COOKIE.length + 1);
    const read = await readAdminSession(withCookie(sealed), config);
    expect(read?.csrf).toBe(started.csrf);
  });

  it("end deletes the cookie with the same attributes", () => {
    const { event, res } = eventFor();
    endAdminSession(event);
    const cookie = setCookieOf(res);
    expect(cookie).toMatch(new RegExp(`^${SESSION_COOKIE}=;`));
    expect(cookie).toMatch(/Max-Age=0/i);
    expect(cookie).toMatch(/;\s*HttpOnly/i);
    expect(cookie).toMatch(/;\s*Secure/i);
    expect(cookie).toMatch(/;\s*Path=\//i);
    expect(cookie).not.toMatch(/Domain=/i);
  });

  it("ignores an x-__Host-ds_admin-session header", async () => {
    const sealed = await sealAdminSession(config.sessionSecret, data);
    const event = eventFor({ [`x-${SESSION_COOKIE.toLowerCase()}-session`]: sealed }).event;
    expect(await readAdminSession(event, config)).toBeNull();
  });
});
