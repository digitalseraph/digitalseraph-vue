import { defineEventHandler, getQuery, sendRedirect, setCookie } from "h3";
import { useAdminConfig } from "../../../utils/adminConfig";
import { safeAdminRedirect } from "../../../utils/adminPaths";
import { readAdminSession } from "../../../utils/adminSession";
import { randomToken } from "../../../utils/base64url";
import { OAUTH_COOKIE, OAUTH_MAX_AGE_S, authorizeUrl, callbackUrl, createPkce } from "../../../utils/githubOAuth";
import { COOKIE_ATTRIBUTES, sealCookieValue } from "../../../utils/sealedCookie";

/** Starts the GitHub sign-in: state, PKCE verifier and target path wait in a sealed cookie for the callback. */
export default defineEventHandler(async (event) => {
  const config = useAdminConfig(event);
  const redirect = safeAdminRedirect(getQuery(event).redirect);
  if (await readAdminSession(event, config)) return sendRedirect(event, redirect, 302);

  const state = randomToken();
  const { verifier, challenge } = await createPkce();
  const cookie = { name: OAUTH_COOKIE, maxAge: OAUTH_MAX_AGE_S };
  const sealed = await sealCookieValue(cookie, config.sessionSecret, { state, verifier, redirect });
  setCookie(event, OAUTH_COOKIE, sealed, { ...COOKIE_ATTRIBUTES, maxAge: OAUTH_MAX_AGE_S });
  return sendRedirect(event, authorizeUrl({ clientId: config.clientId, redirectUri: callbackUrl(event), state, challenge }), 302);
});
