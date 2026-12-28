import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import type { BrowserContext } from "@playwright/test";
import { SESSION_COOKIE, sealAdminSession } from "../../../server/utils/adminSession";

/** Signs the context in without GitHub: seals a session with the e2e server's own secret. */
export async function signIn(context: BrowserContext, baseURL: string): Promise<{ csrf: string }> {
  const { ADMIN_SESSION_SECRET } = parseEnv(readFileSync("tests/e2e/fixtures/admin.env", "utf8"));
  const csrf = crypto.randomUUID();
  const value = await sealAdminSession(ADMIN_SESSION_SECRET!, { userId: 1, login: "e2e", csrf });
  // Domain and path, not `url`: Playwright drops `secure` for an http url, and Chromium then refuses a __Host- cookie.
  const { hostname: domain } = new URL(baseURL);
  await context.addCookies([
    { name: SESSION_COOKIE, value, domain, path: "/", httpOnly: true, secure: true, sameSite: "Lax" },
  ]);
  return { csrf };
}
