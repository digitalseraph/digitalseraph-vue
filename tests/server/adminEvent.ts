import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { createEvent } from "h3";
import type { AdminConfig, AdminEnv } from "../../server/utils/adminConfig";
import { SESSION_COOKIE, sealAdminSession } from "../../server/utils/adminSession";

export const ORIGIN = "https://digitalseraph.com";
export const SESSION_SECRET = "k".repeat(40);

export const adminEnv: AdminEnv = {
  ADMIN_GITHUB_CLIENT_ID: "client-id",
  ADMIN_GITHUB_CLIENT_SECRET: "client-secret-value",
  ADMIN_GITHUB_USER_ID: "42",
  ADMIN_GITHUB_MODERATORS: "me@example.com",
  ADMIN_SESSION_SECRET: SESSION_SECRET,
};

export const adminConfig: AdminConfig = {
  clientId: "client-id",
  clientSecret: "client-secret-value",
  userId: 42,
  moderators: ["me@example.com"],
  sessionSecret: SESSION_SECRET,
};

type EventOptions = { method?: string; headers?: Record<string, string>; env?: AdminEnv; origin?: string };

/** An event as Nitro's Cloudflare preset builds it: the env and the original request are on the context. */
export function adminEvent(path: string, { method = "GET", headers = {}, env = adminEnv, origin = ORIGIN }: EventOptions = {}) {
  const req = new IncomingMessage(new Socket());
  req.method = method;
  req.url = path;
  req.headers = { host: new URL(origin).host, ...headers };
  const res = new ServerResponse(req);
  const event = createEvent(req, res);
  event.context.cloudflare = { env, request: { url: `${origin}${path}` } } as never;
  return { event, res };
}

export async function sessionCookie(csrf = "csrf-token"): Promise<string> {
  return `${SESSION_COOKIE}=${await sealAdminSession(SESSION_SECRET, { userId: 42, login: "me", csrf })}`;
}

/** The Set-Cookie lines of a response. */
export const setCookies = (res: ServerResponse): string[] => [res.getHeader("set-cookie") ?? []].flat().map(String);
