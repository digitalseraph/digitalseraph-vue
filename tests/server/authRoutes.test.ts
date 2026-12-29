// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import logout from "../../server/api/admin/logout.post";
import sessionInfo from "../../server/api/admin/session.get";
import callback from "../../server/routes/admin/auth/callback.get";
import login from "../../server/routes/admin/auth/login.get";
import { SESSION_COOKIE, readAdminSession } from "../../server/utils/adminSession";
import { OAUTH_COOKIE, __setFetcherForTest } from "../../server/utils/githubOAuth";
import { ORIGIN, adminConfig, adminEnv, adminEvent, sessionCookie, setCookies } from "./adminEvent";

const fetcher = vi.fn<typeof fetch>();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** Answers the token exchange, then /user, then /user/emails. */
function gitHubAnswers(user = { id: 42, login: "me" }, email = "me@example.com") {
  fetcher
    .mockResolvedValueOnce(json({ access_token: "gho_token_value" }))
    .mockResolvedValueOnce(json(user))
    .mockResolvedValueOnce(json([{ email, primary: true, verified: true }]));
}

beforeEach(() => {
  fetcher.mockReset();
  __setFetcherForTest(fetcher);
});
afterEach(() => {
  __setFetcherForTest(null);
  vi.restoreAllMocks();
});

/** Starts a sign-in; returns the browser's oauth cookie and the state sent to GitHub. */
async function startSignIn(path = "/admin/auth/login") {
  const { event, res } = adminEvent(path);
  await login(event);
  const cookie = setCookies(res).find((line) => line.startsWith(`${OAUTH_COOKIE}=`)) ?? "";
  const location = new URL(String(res.getHeader("location")), ORIGIN);
  return { res, cookie, pair: cookie.split(";")[0]!, location, state: location.searchParams.get("state")! };
}

async function finishSignIn(state: string, cookie?: string) {
  const path = `/admin/auth/callback?code=the-code&state=${encodeURIComponent(state)}`;
  const { event, res } = adminEvent(path, { headers: cookie ? { cookie } : {} });
  const body = await callback(event);
  return { res, body };
}

const startsSession = (cookies: string[]) => cookies.some((line) => line.startsWith(`${SESSION_COOKIE}=`));
const deletesOAuthCookie = (cookies: string[]) => cookies.some((line) => new RegExp(`^${OAUTH_COOKIE}=;.*Max-Age=0`, "i").test(line));

describe("GET /admin/auth/login", () => {
  it("login sets the oauth cookie and redirects to GitHub", async () => {
    const { res, cookie, location, state } = await startSignIn();
    expect(res.statusCode).toBe(302);
    expect(location.origin + location.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(location.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/admin/auth/callback`);
    expect(state).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(cookie).toMatch(/;\s*Max-Age=600/i);
    for (const attribute of [/;\s*HttpOnly/i, /;\s*Secure/i, /;\s*SameSite=Lax/i, /;\s*Path=\/(;|$)/i]) expect(cookie).toMatch(attribute);
    expect(cookie).not.toMatch(/Domain=/i);
    expect(cookie).not.toContain(state);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("sends the local callback URL under wrangler dev", async () => {
    const { event, res } = adminEvent("/admin/auth/login", { origin: "http://127.0.0.1:3000" });
    await login(event);
    const location = new URL(String(res.getHeader("location")));
    expect(location.searchParams.get("redirect_uri")).toBe("http://127.0.0.1:3000/admin/auth/callback");
  });

  it.each([
    ["/admin/auth/login?redirect=%2Fadmin%2Fwork%2Fx", "/admin/work/x"],
    ["/admin/auth/login?redirect=https%3A%2F%2Fevil.example", "/admin"],
  ])("when signed in, %s redirects to %s", async (path, target) => {
    const { event, res } = adminEvent(path, { headers: { cookie: await sessionCookie() } });
    await login(event);
    expect(res.statusCode).toBe(302);
    expect(res.getHeader("location")).toBe(target);
    expect(setCookies(res)).toEqual([]);
  });

  it("is 503 without config, even if the guard did not run", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { event } = adminEvent("/admin/auth/login", { env: { ...adminEnv, ADMIN_GITHUB_MODERATORS: "" } });
    await expect((async () => login(event))()).rejects.toMatchObject({ statusCode: 503 });
  });
});

describe("GET /admin/auth/callback", () => {
  it("callback with a mismatched state is 400 and makes no request", async () => {
    const { pair } = await startSignIn();
    const { res, body } = await finishSignIn("another-state", pair);
    expect(res.statusCode).toBe(400);
    expect(body).toBe("Sign-in expired, start again.");
    expect(String(res.getHeader("content-type"))).toMatch(/^text\/plain/);
    expect(deletesOAuthCookie(setCookies(res))).toBe(true);
    expect(startsSession(setCookies(res))).toBe(false);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("a second callback with the same state is 400 and makes no request", async () => {
    gitHubAnswers();
    const { pair, state } = await startSignIn();
    const first = await finishSignIn(state, pair);
    expect(first.res.statusCode).toBe(302);
    expect(deletesOAuthCookie(setCookies(first.res))).toBe(true);
    fetcher.mockClear();

    // The browser dropped the cookie, so the reload arrives without it.
    const second = await finishSignIn(state);
    expect(second.res.statusCode).toBe(400);
    expect(second.body).toBe("Sign-in expired, start again.");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("an expired sign-in is 400 and makes no request", async () => {
    const { pair, state } = await startSignIn();
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 601_000);
    const { res } = await finishSignIn(state, pair);
    expect(res.statusCode).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("a callback without a code is 400 and makes no request", async () => {
    const { pair, state } = await startSignIn();
    const { event, res } = adminEvent(`/admin/auth/callback?error=access_denied&state=${state}`, { headers: { cookie: pair } });
    expect(await callback(event)).toBe("Sign-in expired, start again.");
    expect(res.statusCode).toBe(400);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("callback for an allowed user sets the session and redirects to the stored path", async () => {
    gitHubAnswers();
    const { pair, state } = await startSignIn("/admin/auth/login?redirect=%2Fadmin%2Fwork%2Fx");
    const { res } = await finishSignIn(state, pair);
    expect(res.statusCode).toBe(302);
    expect(res.getHeader("location")).toBe("/admin/work/x");

    const cookies = setCookies(res);
    expect(deletesOAuthCookie(cookies)).toBe(true);
    const session = cookies.find((line) => line.startsWith(`${SESSION_COOKIE}=`))!.split(";")[0]!;
    const read = await readAdminSession(adminEvent("/admin", { headers: { cookie: session } }).event, adminConfig);
    expect(read).toMatchObject({ userId: 42, login: "me" });

    const exchange = new URLSearchParams(String(fetcher.mock.calls[0]![1]?.body));
    expect(exchange.get("code")).toBe("the-code");
    expect(exchange.get("redirect_uri")).toBe(`${ORIGIN}/admin/auth/callback`);
    expect(exchange.get("code_verifier")).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it.each([
    ["another id", { id: 43, login: "other" }, "me@example.com"],
    ["an email that is not listed", { id: 42, login: "me" }, "other@example.com"],
  ])("callback for another account is 403 and sets no session: %s", async (_name, user, email) => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    gitHubAnswers(user, email);
    const { pair, state } = await startSignIn();
    const { res, body } = await finishSignIn(state, pair);
    expect(res.statusCode).toBe(403);
    expect(body).toBe("This account may not sign in.");
    expect(startsSession(setCookies(res))).toBe(false);
    expect(String(error.mock.calls[0])).toContain(`${user.id}`);
    expect(String(error.mock.calls[0])).toContain(user.login);
  });

  it("a failed exchange or user request is 502 and never echoes GitHub", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    for (const answers of [
      [json({ error: "bad_verification_code", error_description: "github-text" })],
      [json({ access_token: "gho_token_value" }), json({ message: "github-text" }, 401)],
    ]) {
      for (const answer of answers) fetcher.mockResolvedValueOnce(answer);
      const { pair, state } = await startSignIn();
      const { res, body } = await finishSignIn(state, pair);
      expect(res.statusCode).toBe(502);
      expect(body).toBe("GitHub sign-in failed.");
      expect(startsSession(setCookies(res))).toBe(false);
    }
  });

  it("the oauth cookie is not accepted as a session", async () => {
    const { pair } = await startSignIn();
    const forged = `${SESSION_COOKIE}=${pair.slice(OAUTH_COOKIE.length + 1)}`;
    expect(await readAdminSession(adminEvent("/admin", { headers: { cookie: forged } }).event, adminConfig)).toBeNull();
  });
});

describe("session and logout API", () => {
  it("GET /api/admin/session returns only the login and CSRF token", async () => {
    const { event } = adminEvent("/api/admin/session");
    event.context.adminSession = { userId: 42, login: "me", csrf: "csrf-token", createdAt: 1 };
    expect(await sessionInfo(event)).toEqual({ login: "me", csrf: "csrf-token" });
  });

  it("GET /api/admin/session is 401 if the guard stored no session", async () => {
    const { event } = adminEvent("/api/admin/session");
    await expect((async () => sessionInfo(event))()).rejects.toMatchObject({ statusCode: 401 });
  });

  it("POST /api/admin/logout deletes the session cookie", async () => {
    const { event, res } = adminEvent("/api/admin/logout", { method: "POST" });
    expect(await logout(event)).toEqual({ ok: true });
    expect(setCookies(res)[0]).toMatch(new RegExp(`^${SESSION_COOKIE}=;.*Max-Age=0`, "i"));
  });
});
