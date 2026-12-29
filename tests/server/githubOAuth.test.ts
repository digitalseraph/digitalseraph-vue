// @vitest-environment node
import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authorizeUrl, createPkce, exchangeCode, fetchGitHubUser, isAllowedUser } from "../../server/utils/githubOAuth";
import { adminConfig } from "./adminEvent";

const TOKEN = "gho_token_value";
const exchange = { code: "the-code", verifier: "the-verifier", redirectUri: "https://digitalseraph.com/admin/auth/callback" };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fetcherOf = (...responses: Response[]) => {
  const fetcher = vi.fn<typeof fetch>();
  for (const response of responses) fetcher.mockResolvedValueOnce(response);
  return fetcher;
};
const spyOnError = () => vi.spyOn(console, "error").mockImplementation(() => {});

afterEach(() => vi.restoreAllMocks());

describe("githubOAuth", () => {
  it("authorizeUrl carries state, S256 challenge, user:email scope and allow_signup=false", () => {
    const url = new URL(
      authorizeUrl({ clientId: "client-id", redirectUri: exchange.redirectUri, state: "the-state", challenge: "the-challenge" }),
    );
    expect(url.origin + url.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: "client-id",
      redirect_uri: exchange.redirectUri,
      scope: "user:email",
      state: "the-state",
      code_challenge: "the-challenge",
      code_challenge_method: "S256",
      allow_signup: "false",
    });
  });

  it("challenge is base64url sha256 of the verifier", async () => {
    const { verifier, challenge } = await createPkce();
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(challenge).toBe(createHash("sha256").update(verifier).digest("base64url"));
    expect((await createPkce()).verifier).not.toBe(verifier);
  });

  it("exchangeCode posts code, verifier and redirect_uri with Accept json", async () => {
    const fetcher = fetcherOf(json({ access_token: TOKEN, token_type: "bearer", scope: "user:email" }));
    expect(await exchangeCode(adminConfig, exchange, fetcher)).toBe(TOKEN);

    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe("https://github.com/login/oauth/access_token");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("accept")).toBe("application/json");
    expect(Object.fromEntries(new URLSearchParams(String(init?.body)))).toEqual({
      client_id: "client-id",
      client_secret: "client-secret-value",
      code: "the-code",
      redirect_uri: exchange.redirectUri,
      code_verifier: "the-verifier",
    });
  });

  it("exchangeCode returns null on a 200 with error", async () => {
    const error = spyOnError();
    expect(await exchangeCode(adminConfig, exchange, fetcherOf(json({ error: "bad_verification_code" })))).toBeNull();
    expect(error).toHaveBeenCalledWith("[admin-auth] token exchange failed: bad_verification_code");
  });

  it("exchangeCode returns null on a non-200, a body that is not JSON and a network failure", async () => {
    const error = spyOnError();
    expect(await exchangeCode(adminConfig, exchange, fetcherOf(json({ access_token: TOKEN }, 500)))).toBeNull();
    expect(error).toHaveBeenLastCalledWith("[admin-auth] token exchange failed: 500");
    expect(await exchangeCode(adminConfig, exchange, fetcherOf(new Response("<html>")))).toBeNull();
    expect(error).toHaveBeenLastCalledWith("[admin-auth] token exchange failed: 200");
    expect(await exchangeCode(adminConfig, exchange, vi.fn<typeof fetch>().mockRejectedValue(new Error("boom")))).toBeNull();
    expect(error).toHaveBeenLastCalledWith("[admin-auth] token exchange failed: network error");
  });

  describe("when GitHub takes too long", () => {
    let limits: number[];
    let runOut: () => void;
    beforeEach(() => {
      limits = [];
      const controller = new AbortController();
      runOut = () => controller.abort(new DOMException(`${TOKEN} timed out`, "TimeoutError"));
      vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
        limits.push(ms);
        return controller.signal;
      });
    });
    const aborted = (signal?: AbortSignal | null) =>
      new Promise<never>((_, reject) => {
        if (signal?.aborted) reject(signal.reason);
        signal?.addEventListener("abort", () => reject(signal.reason));
      });
    /** Never answers. */
    const silent: typeof fetch = (_url, init) => aborted(init?.signal);
    /** Sends its headers, and then no body. */
    const stuck: typeof fetch = async (_url, init) =>
      Object.assign(new Response(null), { json: () => aborted(init?.signal) });

    it.each([["no answer", silent], ["half an answer", stuck]])("gives up on the exchange after 10 seconds: %s", async (_name, fetcher) => {
      const error = spyOnError();
      const token = exchangeCode(adminConfig, exchange, fetcher);
      runOut();
      expect(await token).toBeNull();
      expect(limits).toEqual([10_000]);
      expect(error.mock.calls).toEqual([["[admin-auth] token exchange failed: timed out"]]);
    });

    it.each([["no answer", silent], ["half an answer", stuck]])("gives up on the user after 10 seconds: %s", async (_name, fetcher) => {
      const error = spyOnError();
      const user = fetchGitHubUser(TOKEN, fetcher);
      runOut();
      expect(await user).toBeNull();
      expect(limits).toEqual([10_000]);
      expect(error.mock.calls).toEqual([["[admin-auth] GET /user failed: timed out"]]);
    });

    it("gives the emails a limit of their own", async () => {
      await fetchGitHubUser(TOKEN, fetcherOf(json({ id: 42, login: "me" }), json([])));
      expect(limits).toEqual([10_000, 10_000]);
    });
  });

  it("fetchGitHubUser keeps only verified emails, lowercased", async () => {
    const fetcher = fetcherOf(
      json({ id: 42, login: "me" }),
      json([
        { email: "Me@Example.com", primary: true, verified: true },
        { email: "unverified@example.com", primary: false, verified: false },
      ]),
    );
    expect(await fetchGitHubUser(TOKEN, fetcher)).toEqual({ id: 42, login: "me", verifiedEmails: ["me@example.com"] });

    expect(fetcher.mock.calls.map(([url]) => url)).toEqual(["https://api.github.com/user", "https://api.github.com/user/emails"]);
    for (const [, init] of fetcher.mock.calls) {
      const headers = new Headers(init?.headers);
      expect(headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
      expect(headers.get("user-agent")).toBe("digitalseraph-admin");
      expect(headers.get("accept")).toBe("application/vnd.github+json");
      expect(headers.get("x-github-api-version")).toBe("2022-11-28");
    }
  });

  it("fetchGitHubUser returns null when either request fails or is malformed", async () => {
    spyOnError();
    const user = () => json({ id: 42, login: "me" });
    expect(await fetchGitHubUser(TOKEN, fetcherOf(json({}, 401)))).toBeNull();
    expect(await fetchGitHubUser(TOKEN, fetcherOf(user(), json({}, 404)))).toBeNull();
    expect(await fetchGitHubUser(TOKEN, fetcherOf(user(), json({ message: "not a list" })))).toBeNull();
    expect(await fetchGitHubUser(TOKEN, fetcherOf(json({ id: "42", login: "me" }), json([])))).toBeNull();
    expect(await fetchGitHubUser(TOKEN, vi.fn<typeof fetch>().mockRejectedValue(new Error("boom")))).toBeNull();
  });

  it.each([
    ["right id, wrong email", 42, ["other@example.com"], false],
    ["wrong id, right email", 43, ["me@example.com"], false],
    ["both right", 42, ["other@example.com", "me@example.com"], true],
  ])("isAllowedUser needs both the id and an allowed email: %s", (_name, id, verifiedEmails, allowed) => {
    expect(isAllowedUser({ id, verifiedEmails }, adminConfig)).toBe(allowed);
  });

  it("never logs the client secret or token", async () => {
    const error = spyOnError();
    const leaky = new Error(`failed with client-secret-value ${TOKEN} the-code the-verifier`);
    await exchangeCode(adminConfig, exchange, fetcherOf(json({ error: "bad_verification_code", access_token: TOKEN })));
    await exchangeCode(adminConfig, exchange, fetcherOf(json({ access_token: TOKEN }, 500)));
    await exchangeCode(adminConfig, exchange, vi.fn<typeof fetch>().mockRejectedValue(leaky));
    await fetchGitHubUser(TOKEN, fetcherOf(json({ token: TOKEN }, 401)));
    await fetchGitHubUser(TOKEN, vi.fn<typeof fetch>().mockRejectedValue(leaky));

    expect(error).toHaveBeenCalledTimes(5);
    const logged = JSON.stringify(error.mock.calls);
    for (const secret of ["client-secret-value", TOKEN, "the-code", "the-verifier"]) expect(logged).not.toContain(secret);
  });
});
