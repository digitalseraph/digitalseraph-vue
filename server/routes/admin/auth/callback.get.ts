import { defineEventHandler, deleteCookie, getQuery, sendRedirect, setResponseHeader, setResponseStatus, type H3Event } from "h3";
import { useAdminConfig } from "../../../utils/adminConfig";
import { safeAdminRedirect } from "../../../utils/adminPaths";
import { startAdminSession } from "../../../utils/adminSession";
import { OAUTH_COOKIE, OAUTH_MAX_AGE_S, callbackUrl, exchangeCode, fetchGitHubUser, isAllowedUser } from "../../../utils/githubOAuth";
import { COOKIE_ATTRIBUTES, readSealedCookie } from "../../../utils/sealedCookie";

function plainText(event: H3Event, status: number, text: string): string {
  setResponseStatus(event, status);
  setResponseHeader(event, "content-type", "text/plain; charset=utf-8");
  return text;
}

/** Finishes the GitHub sign-in. The oauth cookie works once: a reload or a second tab must start again. */
export default defineEventHandler(async (event) => {
  const config = useAdminConfig(event);
  const signIn = await readSealedCookie(event, { name: OAUTH_COOKIE, maxAge: OAUTH_MAX_AGE_S }, config.sessionSecret);
  deleteCookie(event, OAUTH_COOKIE, COOKIE_ATTRIBUTES);

  const { code, state } = getQuery(event);
  const { state: expectedState, verifier, redirect } = signIn?.data ?? {};
  if (typeof code !== "string" || !code || typeof verifier !== "string" || typeof state !== "string" || state !== expectedState) {
    return plainText(event, 400, "Sign-in expired, start again.");
  }

  const token = await exchangeCode(config, { code, verifier, redirectUri: callbackUrl(event) });
  const user = token ? await fetchGitHubUser(token) : null;
  if (!user) return plainText(event, 502, "GitHub sign-in failed.");
  if (!isAllowedUser(user, config)) {
    console.error(`[admin-auth] refused GitHub user ${user.id} (${user.login})`);
    return plainText(event, 403, "This account may not sign in.");
  }

  await startAdminSession(event, config, user);
  return sendRedirect(event, safeAdminRedirect(redirect), 302);
});
