import type { H3Event } from "h3";
import type { AdminConfig } from "./adminConfig";
import { base64url, randomToken } from "./base64url";
import { requestOrigin } from "./requestOrigin";

export const OAUTH_COOKIE = "__Host-ds_oauth";
export const OAUTH_MAX_AGE_S = 600;

const AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
const TOKEN_URL = "https://github.com/login/oauth/access_token";
const API_URL = "https://api.github.com";
/** For each request, its answer included. Longer than GitHub takes; the author can start again. */
const GITHUB_TIMEOUT_MS = 10_000;

let defaultFetcher: typeof fetch = fetch;

/** Test-only: swap the fetcher the routes use (null restores it). */
export function __setFetcherForTest(next: typeof fetch | null) {
  // Nitro's own form of import.meta.env.TEST: false in the Worker build.
  if (!import.meta.test) throw new Error("__setFetcherForTest is test-only");
  defaultFetcher = next ?? fetch;
}

export async function createPkce(): Promise<{ verifier: string; challenge: string }> {
  const verifier = randomToken();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return { verifier, challenge: base64url(new Uint8Array(digest)) };
}

/** Must match the OAuth app's callback URL, and be the same in the authorize and token requests. */
export const callbackUrl = (event: H3Event): string => `${requestOrigin(event)}/admin/auth/callback`;

export function authorizeUrl(p: { clientId: string; redirectUri: string; state: string; challenge: string }): string {
  const query = new URLSearchParams({
    client_id: p.clientId,
    redirect_uri: p.redirectUri,
    scope: "user:email",
    state: p.state,
    code_challenge: p.challenge,
    code_challenge_method: "S256",
    allow_signup: "false",
  });
  return `${AUTHORIZE_URL}?${query}`;
}

/** Logs only a status or error code: an error object or body could carry the code, secret or token. */
const logFailure = (step: string, reason: string | number) => console.error(`[admin-auth] ${step} failed: ${reason}`);

type GitHubAnswer = { ok: boolean; status: number; json: unknown };

/** Sends one request to GitHub. The answer's `json` is null when it is not JSON. Without an answer, says only why. */
async function askGitHub(
  url: string,
  init: RequestInit,
  fetcher: typeof fetch,
): Promise<GitHubAnswer | { problem: "timed out" | "network error" }> {
  const signal = AbortSignal.timeout(GITHUB_TIMEOUT_MS);
  try {
    const res = await fetcher(url, { ...init, signal });
    const json: unknown = await res.json().catch(() => null);
    if (json === null) signal.throwIfAborted();
    return { ok: res.ok, status: res.status, json };
  } catch {
    return { problem: signal.aborted ? "timed out" : "network error" };
  }
}

/** Trades the callback's code for an access token, or null (logged) when GitHub refuses or cannot be reached. */
export async function exchangeCode(
  config: AdminConfig,
  p: { code: string; verifier: string; redirectUri: string },
  fetcher: typeof fetch = defaultFetcher,
): Promise<string | null> {
  const init = {
    method: "POST",
    headers: { Accept: "application/json" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      code: p.code,
      redirect_uri: p.redirectUri,
      code_verifier: p.verifier,
    }),
  };
  const answer = await askGitHub(TOKEN_URL, init, fetcher);
  if ("problem" in answer) {
    logFailure("token exchange", answer.problem);
    return null;
  }

  // GitHub answers a refused code with a 200 and { error }.
  const json = answer.json as { access_token?: unknown; error?: unknown } | null;
  if (answer.ok && !json?.error && typeof json?.access_token === "string") return json.access_token;
  logFailure("token exchange", typeof json?.error === "string" ? json.error : answer.status);
  return null;
}

async function getFromApi(path: string, token: string, fetcher: typeof fetch): Promise<unknown> {
  const init = {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "User-Agent": "digitalseraph-admin",
      "X-GitHub-Api-Version": "2022-11-28",
    },
  };
  const answer = await askGitHub(`${API_URL}${path}`, init, fetcher);
  if ("json" in answer && answer.ok && answer.json) return answer.json;
  logFailure(`GET ${path}`, "problem" in answer ? answer.problem : answer.status);
  return null;
}

/** The signed-in GitHub account with its verified emails, lowercased, or null when a request fails. */
export async function fetchGitHubUser(
  token: string,
  fetcher: typeof fetch = defaultFetcher,
): Promise<{ id: number; login: string; verifiedEmails: string[] } | null> {
  const user = (await getFromApi("/user", token, fetcher)) as { id?: unknown; login?: unknown } | null;
  if (typeof user?.id !== "number" || typeof user.login !== "string") return null;

  const emails = (await getFromApi("/user/emails", token, fetcher)) as { email?: unknown; verified?: unknown }[] | null;
  if (!Array.isArray(emails)) return null;
  const verifiedEmails = emails.flatMap(({ email, verified }) =>
    verified === true && typeof email === "string" ? [email.toLowerCase()] : [],
  );
  return { id: user.id, login: user.login, verifiedEmails };
}

/** Both the numeric id and one verified email must match the config. */
export function isAllowedUser(user: { id: number; verifiedEmails: string[] }, config: AdminConfig): boolean {
  return user.id === config.userId && user.verifiedEmails.some((email) => config.moderators.includes(email));
}
