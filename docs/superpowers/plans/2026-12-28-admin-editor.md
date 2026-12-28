# Admin editor (plan 2 of 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** David edits every content type at `/admin` after a GitHub sign-in, with autosaved drafts, a CodeMirror prose editor beside a live themed preview, schema-generated forms, image upload to R2, and a Publish button that is live on the next request.

**Architecture:** A Nitro middleware guards every admin path (normalised the way the router sees it): it fails closed with 503 when the auth secrets are missing, sends `private, no-store` and `noindex`, requires a sealed session cookie and, for state-changing API calls, a same-origin `Origin` plus a CSRF token. The admin API (`/api/admin/*`) wraps a small `adminRepo` over the plan 1 tables and calls plan 1's `publish()` then `purgeSiteCache()`. The admin UI is a client-rendered Nuxt route tree (`ssr: false`) that `app.vue` renders without `<ThemedView>`; the preview is a same-origin iframe (`/admin/preview`) that renders the theme's own layout and view from a server-rendered minimark body sent by `postMessage`.

**Tech Stack:** Nuxt 4.7 / Nitro 2.14 (`cloudflare_module`, h3 1.15 `sealSession`/`unsealSession`), Vue 3, Pinia, zod 4.6, Cloudflare D1 + drizzle-orm 0.45, Cloudflare R2, CodeMirror 6 (`@codemirror/state` 6.7, `@codemirror/view` 6.44, `@codemirror/commands` 6.11, `@codemirror/language` 6.13, `@codemirror/lang-markdown` 6.5, `@codemirror/search` 6.7, `@lezer/highlight` 1.2), GitHub OAuth (web flow with PKCE), Vitest 4 (`app` and `server` projects), Playwright against `wrangler dev`.

**Spec:** `docs/superpowers/specs/2026-12-28-custom-admin-design.md` (section Admin, plus Anti-goals, Constraints and Decided). Plan 1 (shipped as `e7c18cf`): `docs/superpowers/plans/2026-12-28-content-database.md`; runbook `docs/runbooks/content-database.md`.

## Global Constraints

- Work only on branch `feat/admin-editor`. master auto-deploys on push: merge only when the whole plan is green, and only with David's yes (Task 13).
- Never run an outward step in a code task: no R2 bucket creation, no `wrangler secret put|delete`, no GitHub OAuth app edits, no WAF change, no remote D1 writes, no push. Task 13 lists them.
- Drafts never appear on public pages, `/feed.xml`, `/sitemap.xml` or `/api/content/*`; only Publish changes the live site. `server/utils/contentRepo.ts` stays the only public read path and is not edited.
- The editor never rewrites what David typed: no key sorting, no trimming, no Markdown reformatting. `bodyMd` is stored exactly as the editor's `state.doc.toString()` (CodeMirror joins lines with `\n`; that is the only accepted change).
- Every response under `/admin`, `/admin/*` and `/api/admin/*` (errors and redirects included) sends `cache-control: private, no-store` and `x-robots-tag: noindex, nofollow`. The edge cache never stores them (`isCacheableRequest` already excludes the paths, and any app cookie bypasses the cache; keep both).
- Fail closed: missing or invalid auth config answers 503 on every admin path, sign-in included. The reason is logged as `[admin] disabled: <reason>`, never with a value.
- Sign-in is allowed only when the GitHub user's numeric id equals `ADMIN_GITHUB_USER_ID` and one of the account's verified emails is in `ADMIN_GITHUB_MODERATORS` (comma-separated, case-insensitive). Both are required.
- Worker secrets (names fixed): `ADMIN_GITHUB_CLIENT_ID`, `ADMIN_GITHUB_CLIENT_SECRET`, `ADMIN_GITHUB_USER_ID`, `ADMIN_GITHUB_MODERATORS`, `ADMIN_SESSION_SECRET` (at least 32 characters). Read from `event.context.cloudflare.env`, never from `runtimeConfig` (nothing auth-related is baked into the build).
- Session cookie `__Host-ds_admin`: sealed with h3 (iron, AES-256-CBC + HMAC), `HttpOnly; Secure; SameSite=Lax; Path=/`, no Domain, max age 7 days (`SESSION_MAX_AGE_S = 604_800`). Lax, not Strict: the first `/admin` load after GitHub's redirect chain counts as cross-site and would drop a Strict cookie.
- Pages load data once and render only `<ThemedView>`; the admin tree (`app/pages/admin/**`) is outside that system, renders no theme view except in `/admin/preview`, and must not change any public page's look or bundle.
- No colour literals in `.vue` files (`tests/unit/noInlineColours.test.ts`); admin colours come from `app/assets/css/tokens.css` through `app/assets/css/admin.css`. Motion respects `prefers-reduced-motion`. Shared logic in composables or `app/utils/admin/*`, never in a view or page.
- `server/utils/*` import everything explicitly (no Nitro auto-imports); only `server/api`, `server/routes`, `server/middleware`, `server/plugins` use auto-imports. Server tests live under `tests/server` (`// @vitest-environment node`).
- Every admin request body is validated with zod before use; an invalid body is 400 with `{ issues }`, never a 500.
- The CSP stays Report-Only. Rendered code fences keep inline highlight styles; enforcing CSP without `'unsafe-inline'` styles would need mdc's compressed classes (out of scope).
- Docs and commits: sentence case headers, no em dashes (use ` - `), conventional commits, no AI attribution or co-author trailers. Commands: never `2>&1`; separate commands instead of long `&&` chains.

### Rulings for the executor (verified or not)

- Verified in `node_modules` (h3 1.15.11): `sealSession(event, config)` seals `event.context.sessions[name]` when present; `unsealSession(event, config, sealed)` checks `maxAge` against `createdAt` and throws on expiry or tampering; `getSession`/`useSession` create a session and send `Set-Cookie` when none exists, and also read an `x-<name>-session` header unless `sessionHeader: false`. So: read with `getCookie` + `unsealSession` (no cookie on unauthenticated requests), write with `sealAdminSession` + `setCookie`; never call `useSession`.
- Verified (GitHub docs, "Authorizing OAuth apps"): authorize `GET https://github.com/login/oauth/authorize` with `client_id`, `redirect_uri`, `scope`, `state`, `code_challenge` (S256 of the verifier), `code_challenge_method=S256`, `allow_signup=false`; token `POST https://github.com/login/oauth/access_token` with `client_id`, `client_secret`, `code`, `redirect_uri`, `code_verifier` and `Accept: application/json`, answering `{ access_token, token_type, scope }` or a 200 with `{ error }`; user `GET https://api.github.com/user` with `Authorization: Bearer <token>`. An OAuth app has one callback URL; `redirect_uri` must match it exactly. Loopback callbacks (`http://127.0.0.1/...`) ignore the port. Also send `User-Agent: digitalseraph-admin`, `Accept: application/vnd.github+json` and `X-GitHub-Api-Version: 2022-11-28` to the REST API. Emails: `GET https://api.github.com/user/emails` (scope `user:email`) returns `[{ email, primary, verified }]`.
- Verified (Cloudflare docs, R2 Workers API): `put(key, value, { httpMetadata: { contentType, cacheControl }, onlyIf })`, `get(key)` returns `R2ObjectBody | null` with `body`, `httpEtag`, `writeHttpMetadata(headers)`; binding `[[r2_buckets]] binding = "MEDIA" bucket_name = "digitalseraph-vue-media"`.
- Verified in `node_modules` (zod 4.6.6): `schema.def.type` (`"object" | "string" | "number" | "boolean" | "array" | "optional" | "default" | "enum"`), `.shape`, `.element`, `.unwrap()` on optional and default, `.options` on enum, `def.checks` on a string with a regex.
- Verified (npm registry, 2026-12-28): `@codemirror/state` 6.7.6, `@codemirror/view` 6.44.5, `@codemirror/commands` 6.11.2, `@codemirror/language` 6.13.1, `@codemirror/lang-markdown` 6.5.3, `@codemirror/search` 6.7.3, `@lezer/highlight` 1.2.5. Install those individually, not the `codemirror` meta package (it pulls autocomplete and lint, which are not used). No `@codemirror/language-data` (large; code fences stay plain inside the editor).
- Drag to reorder: native HTML5 drag and drop plus "Move up" / "Move down" buttons on each list item (the buttons are the keyboard and touch path). No library.
- Not verified, check while implementing: (1) `wrangler dev --env-file <file>` in wrangler 4.177 (it was used by the Studio e2e config before plan 1, `git show e7c18cf^:tests/e2e/playwright.config.ts`); (2) Chromium in Playwright accepts a `__Host-` `Secure` cookie on `http://localhost` (expected yes, localhost is a secure context); if not, the e2e server runs on `http://127.0.0.1`; (3) route rule `ssr: false` on `/admin/**` serves the SPA shell from the Worker with the guard's headers intact; (4) the `/admin/preview` `x-frame-options: SAMEORIGIN` set in middleware wins over the `/**` route rule's `DENY` (Task 2 e2e asserts the final header); (5) the Worker bundle resolves mdc's `#mdc-imports` / `#mdc-configs` once an admin route imports `server/utils/markdown.ts` (Task 4 build plus a publish e2e with a code fence).
- The head script (`app/themes/headScript.ts`) adds `html.theme-pending` (hiding `#__nuxt` for up to 1.5 s) whenever a stored theme differs from `data-site-theme`. The admin has no `data-site-theme`, so the admin shell and the preview page remove `THEME_PENDING_CLASS` on mount. Do not edit `HEAD_SCRIPT` (its hash is pinned in `public/_headers`).
- Theme store writes: in the admin and preview, only `activate()` and a direct `mode` + `apply()` are used. `switchTheme`, `setMode` and the picker write the visitor's stored theme and must not be called by preview code; `toggle()` in the admin header is allowed (it is David's own mode preference).
- Rate limiting: Free plan, one WAF rule. Extend it to the sign-in path only: `starts_with(http.request.uri.path, "/api/content/") or starts_with(http.request.uri.path, "/admin/auth/")`. Do not add `/api/admin/` (autosave and preview while typing would trip 20 requests per 10 s). Outward, Task 13.

## Review Focus

1. A path variant of an admin URL (`/ADMIN`, `//admin`, `/Admin/work/x`, `/api/Admin/items`, `/admin%2Fwork`) reaches the SPA shell or an API handler without the guard. Expected: the guard matches on the normalised path, so it redirects (pages) or answers 401 (API). (Task 2 tests.)
2. David has a non-default theme stored from browsing the site, then opens `/admin`. Expected: the admin is visible at once, not hidden by `theme-pending` for 1.5 s, and the preview's theme choice never changes his stored public theme. (Tasks 6 and 10 tests.)
3. Two tabs edit the same item, or a tab stays open after a publish. Expected: the stale tab's save is refused with 409, it shows "Changed elsewhere - reload", and the newer draft is kept. (Tasks 3 and 8 tests.)
4. An upload is an SVG, HTML renamed `.png`, an empty file or larger than 10 MB. Expected: 415 or 413, nothing stored, the editor removes its placeholder and says why. (Task 5 tests.)
5. The OAuth callback is hit twice (reload, double navigation) or with a state that does not match. Expected: no second code exchange with GitHub, a plain "Sign-in expired, start again" 400, and no session. (Task 2 tests.)

---

### Task 1: Admin config, paths, session and CSRF utils

**Files:**
- Create: `server/utils/adminConfig.ts`, `server/utils/adminPaths.ts`, `server/utils/adminSession.ts`, `server/utils/csrf.ts`
- Modify: `server/utils/edgeCache.ts` (import `normalizePath` from `adminPaths.ts` instead of its local copy; behaviour unchanged)
- Test: `tests/server/adminConfig.test.ts`, `tests/server/adminPaths.test.ts`, `tests/server/adminSession.test.ts`, `tests/server/csrf.test.ts`

**Interfaces:**
- Produces (`adminConfig.ts`):
  - `type AdminEnv = { ADMIN_GITHUB_CLIENT_ID?: string; ADMIN_GITHUB_CLIENT_SECRET?: string; ADMIN_GITHUB_USER_ID?: string; ADMIN_GITHUB_MODERATORS?: string; ADMIN_SESSION_SECRET?: string }`
  - `type AdminConfig = { clientId: string; clientSecret: string; userId: number; moderators: string[]; sessionSecret: string }` (moderators trimmed, lowercased, empties dropped)
  - `readAdminConfig(env: AdminEnv | undefined): { ok: true; config: AdminConfig } | { ok: false; problem: string }` - problems name the field, never its value: `"GitHub client ID and secret must both be set"`, `"ADMIN_GITHUB_USER_ID must be a positive integer"`, `"ADMIN_GITHUB_MODERATORS must list at least one email"`, `"ADMIN_SESSION_SECRET must be at least 32 characters"`.
- Produces (`adminPaths.ts`):
  - `normalizePath(path: string): string | undefined` (moved verbatim from `edgeCache.ts`)
  - `type AdminArea = "auth" | "api" | "page"`; `adminArea(path: string): AdminArea | null` on the normalised path: `/admin/auth/*` is `auth`, `/api/admin` and below is `api`, `/admin` and below is `page`; an undecodable path under either prefix counts as `page`/`api` (fail closed: decode failure with a raw prefix match still guards).
  - `safeAdminRedirect(value: unknown): string` - returns `value` when it matches `/^\/admin(\/[a-z0-9-]+)*$/`, else `"/admin"`.
- Produces (`adminSession.ts`):
  - `SESSION_COOKIE = "__Host-ds_admin"`, `SESSION_MAX_AGE_S = 604_800`
  - `type AdminSessionData = { userId: number; login: string; csrf: string }`; `type AdminSession = AdminSessionData & { createdAt: number }`
  - `sealAdminSession(password: string, data: AdminSessionData, now?: number): Promise<string>` - h3 `sealSession` on a stub event whose `context.sessions[SESSION_COOKIE]` is `{ id: crypto.randomUUID(), createdAt: now, data }`, config `{ password, name: SESSION_COOKIE, maxAge: SESSION_MAX_AGE_S, sessionHeader: false }`. Also used by the e2e helper (Task 2).
  - `readAdminSession(event: H3Event, config: AdminConfig): Promise<AdminSession | null>` - `getCookie` + `unsealSession`; null when absent, tampered, expired, or `userId !== config.userId`.
  - `startAdminSession(event: H3Event, config: AdminConfig, user: { id: number; login: string }): Promise<AdminSession>` - new random `csrf` (32 bytes, base64url), `setCookie` with the Global Constraints attributes.
  - `endAdminSession(event: H3Event): void` - `deleteCookie` with the same attributes.
- Produces (`csrf.ts`): `isSafeMethod(method: string): boolean` (GET, HEAD); `checkCsrf(event: H3Event, session: AdminSession): boolean` - true for safe methods; else `Origin` header must equal `getRequestURL(event).origin` and `x-csrf-token` must equal `session.csrf` (constant-time compare over equal-length byte arrays).

- [ ] **Step 1: Write the failing tests.**
  - `adminConfig.test.ts`: `"accepts a complete config"` (moderators `" A@x.com, ,b@y.com "` become `["a@x.com","b@y.com"]`, `userId === 123`); `it.each` over each missing or bad field (`userId` `"0"`, `"12a"`, `"-4"`; secret of 31 chars) asserting the exact problem string; `"never includes a value in the problem"` (secret value absent from every message).
  - `adminPaths.test.ts`: `it.each(["/admin", "/admin/work/x", "/ADMIN", "//admin", "/Admin/About", "/admin%2Fwork"])("%s is a page")`; `it.each(["/api/admin/items", "/api/Admin/items", "/api//admin/x"])("%s is api")`; `"/admin/auth/callback is auth"`; `it.each(["/", "/administrator", "/work/admin", "/api/content/site"])("%s is not admin")`; `safeAdminRedirect`: accepts `/admin/writing/2026-01-01-hello`; rejects `//evil.com`, `/admin/../x`, `https://x`, `/admin?x=1`, `/\\evil`, `42` (all give `"/admin"`).
  - `adminSession.test.ts` (build events with `createEvent` from h3 on a mock `IncomingMessage`, or the `h3` test helpers already used in `tests/server`): `"round-trips a sealed session"`; `"returns null for a tampered cookie"`; `"returns null after 7 days"` (seal with `now - 604_801_000`); `"returns null when the user id no longer matches the config"`; `"start sets an HttpOnly Secure SameSite=Lax __Host- cookie with Path=/ and no Domain"` (parse the `Set-Cookie` header); `"ignores an x-__Host-ds_admin-session header"`.
  - `csrf.test.ts`: `"allows GET without a token"`; `"refuses POST without Origin"`; `"refuses POST from another origin"`; `"refuses a wrong token"`; `"accepts same origin with the session token"`.
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/server/adminConfig.test.ts tests/server/adminPaths.test.ts tests/server/adminSession.test.ts tests/server/csrf.test.ts` - Expected: FAIL, modules missing.
- [ ] **Step 3: Implement** the four modules and the `edgeCache.ts` import.
- [ ] **Step 4: Verify.** `pnpm exec vitest run tests/server --coverage` - Expected: all pass, including the unchanged `edgeCache.test.ts`; the four new files at or above 80% lines.
- [ ] **Step 5: Commit.** `git add server/utils tests/server` then `git commit -m "feat: add admin config, session and CSRF utils"`

---

### Task 2: GitHub sign-in, the admin guard and the admin e2e harness

**Files:**
- Create: `server/utils/githubOAuth.ts`, `server/middleware/20.admin-guard.ts`, `server/routes/admin/auth/login.get.ts`, `server/routes/admin/auth/callback.get.ts`, `server/api/admin/session.get.ts`, `server/api/admin/logout.post.ts`, `tests/e2e/fixtures/admin.env`, `tests/e2e/admin/session.ts`, `tests/e2e/admin/guard.spec.ts`
- Modify: `tests/e2e/playwright.config.ts` (third server and `admin` project), `package.json` (script `e2e:db:admin`), `.env.example` (the five `ADMIN_*` names with a one-line note each; `.dev.vars` for local runs; a separate dev OAuth app with callback `http://127.0.0.1:3000/admin/auth/callback`), `tests/unit/noSecretsInBuild.test.ts` (FORBIDDEN also holds the e2e `ADMIN_SESSION_SECRET` value read from `admin.env`)
- Test: `tests/server/githubOAuth.test.ts`, `tests/server/adminGuard.test.ts`, `tests/server/authRoutes.test.ts`

**Interfaces:**
- Consumes: Task 1 (all of it).
- Produces (`githubOAuth.ts`, every network call takes `fetcher: typeof fetch = fetch`):
  - `OAUTH_COOKIE = "__Host-ds_oauth"`, `OAUTH_MAX_AGE_S = 600`
  - `createPkce(): Promise<{ verifier: string; challenge: string }>` - verifier base64url of 32 random bytes (43 chars); challenge base64url SHA-256 of it.
  - `authorizeUrl(p: { clientId: string; redirectUri: string; state: string; challenge: string }): string` - scope `user:email`, `allow_signup=false`, `code_challenge_method=S256`.
  - `exchangeCode(config: AdminConfig, p: { code: string; verifier: string; redirectUri: string }, fetcher?): Promise<string | null>` - access token or null (non-200, `error` in JSON, network failure); logs `[admin-auth] token exchange failed: <status or GitHub error code>`, never the code, secret or token.
  - `fetchGitHubUser(token: string, fetcher?): Promise<{ id: number; login: string; verifiedEmails: string[] } | null>` - `/user` then `/user/emails`, emails lowercased, verified only.
  - `isAllowedUser(user: { id: number; verifiedEmails: string[] }, config: AdminConfig): boolean`
- Middleware `20.admin-guard.ts`, for `adminArea(event.path) !== null` only: (1) set `cache-control: private, no-store` and `x-robots-tag: noindex, nofollow`; for page `/admin/preview` also `x-frame-options: SAMEORIGIN`; (2) `readAdminConfig(event.context.cloudflare?.env)`; not ok: log and throw 503; (3) `auth` area: pass through; (4) `readAdminSession`; none: `page` 302 to `/admin/auth/login?redirect=<safeAdminRedirect(normalised path)>`, `api` 401; (5) `api` and not `checkCsrf`: 403; (6) store the session on `event.context.adminSession`.
- `GET /admin/auth/login?redirect=` - signed in: 302 to the safe redirect. Else seals `{ state, verifier, redirect }` into `OAUTH_COOKIE` (10 min, same cookie attributes) and 302s to `authorizeUrl` with `redirectUri = <request origin>/admin/auth/callback`.
- `GET /admin/auth/callback?code&state` - reads and immediately deletes `OAUTH_COOKIE`; missing, expired or state mismatch: 400 text `Sign-in expired, start again.` with no GitHub request; exchange or user failure: 502 text `GitHub sign-in failed.`; `!isAllowedUser`: 403 text `This account may not sign in.` (log the GitHub id and login); allowed: `startAdminSession`, 302 to the stored redirect. Text responses are `text/plain`, never echo GitHub's body.
- `GET /api/admin/session` returns `AdminSessionInfo = { login: string; csrf: string }` (type in `shared/types/admin.ts`, created here with just this type; Task 3 adds the rest).
- `POST /api/admin/logout` - `endAdminSession`, returns `{ ok: true }` (the guard has already checked the session and CSRF).
- e2e harness: `tests/e2e/fixtures/admin.env` holds dummy, test-only values (a header comment says so): client id `e2e-client-id`, secret `e2e-client-secret`, user id `1`, moderators `e2e@example.com`, a 48-character session secret. Script `e2e:db:admin` = remove `.wrangler/e2e-admin`, migrate and seed it like `e2e:db`. Third `webServer` on `port + 2`: `pnpm e2e:db:admin && pnpm exec wrangler dev --port <port+2> --persist-to .wrangler/e2e-admin --env-file tests/e2e/fixtures/admin.env`. Project `admin`: `testMatch: "admin/**/*.spec.ts"`, `baseURL` on that port; `chromium` gets `testIgnore` for `admin/**`. The main server keeps no admin env, so it is the fail-closed server.
- `tests/e2e/admin/session.ts`: `signIn(context: BrowserContext, baseURL: string): Promise<{ csrf: string }>` - reads `admin.env`, `sealAdminSession(secret, { userId: 1, login: "e2e", csrf })`, `context.addCookies([{ name: "__Host-ds_admin", value, url: baseURL, httpOnly: true, secure: true, sameSite: "Lax" }])`. Each admin spec creates its own items with unique slugs, so files can run in parallel.

- [ ] **Step 1: Write the failing tests.**
  - `githubOAuth.test.ts`: `"authorizeUrl carries state, S256 challenge, user:email scope and allow_signup=false"`; `"challenge is base64url sha256 of the verifier"` (compare with `node:crypto`); `"exchangeCode posts code, verifier and redirect_uri with Accept json"`; `"exchangeCode returns null on a 200 with error"`; `"fetchGitHubUser keeps only verified emails, lowercased"`; `"isAllowedUser needs both the id and an allowed email"` (`it.each`: right id wrong email, wrong id right email, both right); `"never logs the client secret or token"`.
  - `adminGuard.test.ts` (call the middleware handler with built events): `"503 on /admin when ADMIN_SESSION_SECRET is short, and logs no value"`; `"503 on /admin/auth/login when config is missing"`; `"302 to login with the redirect for /Admin/work/x"` (location `/admin/auth/login?redirect=%2Fadmin%2Fwork%2Fx`); `"401 on /api/Admin/items without a session"`; `"403 on POST /api/admin/items/work/x without the CSRF token"`; `"passes a signed-in GET and stores the session"`; `"sets no-store and noindex on every admin response, including the 503"`; `"leaves /work and /administrator untouched"` (no headers set).
  - `authRoutes.test.ts`: `"login sets the oauth cookie and redirects to GitHub"`; `"callback with a mismatched state is 400 and makes no request"`; `"a second callback with the same state is 400 and makes no request"` (the first deletes the cookie); `"callback for an allowed user sets the session and redirects to the stored path"`; `"callback for another account is 403 and sets no session"`. Stub the fetcher by injecting it through a module-level `__setFetcherForTest` in `githubOAuth.ts`, guarded by `import.meta.env.TEST` like `app/themes/registry.ts`.
  - `tests/e2e/admin/guard.spec.ts`: `"/admin without a session redirects to /admin/auth/login"`; `"/admin/auth/login redirects to github.com with a state"` (check `Location` only, `maxRedirects: 0`); `"signed in, /admin answers 200 with private, no-store and noindex"`; `"/api/admin/items is 401 without a session"`; `"/admin/preview sends x-frame-options SAMEORIGIN"`; `"/admin and /admin/auth/login are 503 on the server with no admin config"` (request against the main server's base URL).
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/server/githubOAuth.test.ts tests/server/adminGuard.test.ts tests/server/authRoutes.test.ts` - Expected: FAIL, modules missing.
- [ ] **Step 3: Implement** the util, middleware, routes and harness above. `/admin` itself may 404 until Task 6 adds the page; the guard e2e for a signed-in 200 can use `GET /api/admin/session` until then and switch to `/admin` in Task 6.
- [ ] **Step 4: Verify.** `pnpm exec vitest run tests/server`, `pnpm build`, `pnpm exec vitest run tests/unit/noSecretsInBuild.test.ts`, `pnpm test:e2e` - Expected: all pass, admin project included.
- [ ] **Step 5: Commit.** `git add server tests shared package.json .env.example` then `git commit -m "feat: add GitHub sign-in and the fail-closed admin guard"`

---

### Task 3: Publish guard fix and the admin repository

**Files:**
- Create: `server/utils/adminRepo.ts`
- Modify: `server/utils/publish.ts` (the `unchanged` condition), `server/utils/slugParam.ts` (export `SLUG_PATTERN`), `shared/types/admin.ts` (the types below)
- Test: `tests/server/publish.test.ts` (one added test), `tests/server/adminRepo.test.ts`

**Interfaces:**
- Consumes: `Db`, tables, `Draft<T>`, `SINGLETON_ID` (`server/db/schema.ts`); `createTestDb()`; `toImportSql`/`readContentDir` for fixtures.
- Produces (`publish.ts`): when the read row's `draftUpdatedAt` is null, the UPDATE also requires `isNotNull(table.draft)`, so a second concurrent publish of the same read is a `conflict`.
- Produces (`shared/types/admin.ts`):
  - `type Issue = { path: (string | number)[]; message: string }`
  - `type AdminListItem = { slug: string; title: string; status: PublishStatus; hasDraft: boolean; date: string | null; draftUpdatedAt: number | null; publishedAt: number | null }` (`title` = draft title, else published title, else slug; `date` is writing's date or work's year as a string)
  - `type AdminLists = { work: AdminListItem[]; writing: AdminListItem[] }` - drafts-only first, then writing by date desc, work by year desc
  - `type EditableItem = { ref: ContentRef; status: PublishStatus; data: Record<string, unknown>; bodyMd: string | null; hasDraft: boolean; neverPublished: boolean; draftUpdatedAt: number | null; publishedAt: number | null }` (`data` and `bodyMd` are the draft's when one exists, else the published values rebuilt from the columns; `bodyMd` null for site and resume)
  - `type SaveDraftInput = { data: Record<string, unknown>; bodyMd?: string; base: number | null; basePublishedAt: number | null }`; `type SaveDraftResult = { ok: true; draftUpdatedAt: number; issues: Issue[] } | { ok: false; reason: "conflict" | "not-found" }`
  - `type PublishResponse = { ok: true; publishedAt: number; purge: "ok" | "not-configured" | "failed" }`
  - `type UploadResult = { key: string; url: string }`
  - `type PreviewView = "post" | "workDetail" | "about"`; `type PreviewMessage = { type: "preview"; view: PreviewView; theme: ThemeId; mode: "dark" | "light"; props: Record<string, unknown> } | { type: "ready" }`
- Produces (`adminRepo.ts`), all taking `db: Db` first:
  - `listItems(db): Promise<AdminLists>`
  - `getEditable(db, ref: ContentRef): Promise<EditableItem | null>` (a missing singleton row is null)
  - `saveDraft(db, ref, input: SaveDraftInput, now?: Date): Promise<SaveDraftResult>` - one conditional write: the row's `draft_updated_at IS base` and `published_at IS basePublishedAt` (both null-safe, so a publish since the editor loaded is a conflict even when `base` is null), else `conflict`; sets `draft = { data, bodyMd }` exactly as given and `draft_updated_at = max(now, base + 1)` so two saves in the same millisecond still differ; a missing singleton row is inserted (`base` and `basePublishedAt` must both be null); `issues` = the type's schema `safeParse(data)` issues mapped to `Issue` (an invalid draft is still saved).
  - `discardDraft(db, ref, base: number | null): Promise<"ok" | "not-found" | "never-published" | "conflict">` - clears `draft` and `draft_updated_at` in one UPDATE whose WHERE has `draft_updated_at IS base`; when nothing matched: a missing row is `not-found`, a row with nothing published to fall back to is `never-published`, otherwise `conflict`.
  - `createItem(db, type: "work" | "writing", slug: string, title: string, now?: Date): Promise<"ok" | "exists">` - inserts `status = 'draft'` with a starter draft: writing `{ title, date: <now as YYYY-MM-DD, UTC>, tags: [], excerpt: "" }`, work `{ title, year: <now UTC year>, role: "", stack: [], featured: false, summary: "" }`, `bodyMd: ""`, `draft_updated_at = now`.
  - `deleteItem(db, type: "work" | "writing", slug: string): Promise<{ deleted: boolean; wasPublished: boolean }>`

- [ ] **Step 1: Write the failing tests.**
  - `publish.test.ts`: `"a second publish of the same read is a conflict when draft_updated_at was null"` (row with a draft and null `draft_updated_at`; wrapped `db` runs a full publish between the second call's read and write; second returns `{ ok: false, reason: "conflict" }`).
  - `adminRepo.test.ts`: `"listItems puts draft-only posts first and titles them from the draft"`; `"getEditable returns the draft over the published values"`; `"getEditable rebuilds published work data without null optional fields"` (no `cover: null`); `"saveDraft stores bodyMd byte for byte"` (`"# T\n\n\tcode  \n- x"` with no final newline round-trips; data key order as given); `"saveDraft with a stale base is a conflict and keeps the newer draft"`; `"saveDraft from a tab opened before another tab's publish is a conflict"` (a real save and publish in between; the published row and the draft are untouched); `"saveDraft right after your own publish works with base null and the new publishedAt"`; `"two saves in the same millisecond get increasing draft_updated_at"`; `"saveDraft saves an invalid draft and returns its issues"` (date `"2026-1-2"`, issue path `["date"]`); `"saveDraft inserts a missing singleton"`; `"discardDraft refuses a never-published post"`; `"discardDraft on a published post restores the published values"`; `"discardDraft with a stale base is a conflict and keeps the newer draft"`; `"createItem makes an invisible draft"` (`listPosts` and `getPost` from `contentRepo` do not return it); `"createItem on an existing slug is exists"`; `"deleteItem reports wasPublished"`.
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/server/publish.test.ts tests/server/adminRepo.test.ts` - Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the guard change, types and `adminRepo.ts`.
- [ ] **Step 4: Verify.** `pnpm exec vitest run tests/server --coverage`, `pnpm typecheck` - Expected: pass; `adminRepo.ts` and `publish.ts` at or above 80% lines.
- [ ] **Step 5: Commit.** `git commit -m "feat: add the admin content repository and harden publish"`

---

### Task 4: Admin content API (items, drafts, publish, preview)

**Files:**
- Create: `server/utils/contentRefParam.ts`, `server/utils/adminBodies.ts`, `server/api/admin/items/index.get.ts`, `server/api/admin/items/[...ref].get.ts`, `server/api/admin/items/[...ref].post.ts`, `server/api/admin/items/[...ref].delete.ts`, `server/api/admin/draft/[...ref].put.ts`, `server/api/admin/draft/[...ref].delete.ts`, `server/api/admin/publish/[...ref].post.ts`, `server/api/admin/preview.post.ts`, `tests/e2e/admin/api.spec.ts`
- Test: `tests/server/contentRefParam.test.ts`, `tests/server/adminBodies.test.ts`, `tests/server/adminPublishRoute.test.ts`

**Interfaces:**
- Consumes: Task 3 repo and types; `publish()`, `purgeSiteCache()`, `renderMarkdown()`, `useDb()`; `event.context.adminSession` (Task 2).
- Produces (`contentRefParam.ts`): `parseContentRef(raw: string): ContentRef | null` - `about`, `site`, `resume` alone; `work/<slug>` and `writing/<slug>` with `SLUG_PATTERN`; anything else (extra segments, upper case, empty slug, `work` alone) null. `readContentRef(event: H3Event): ContentRef` - from the `ref` param, 404 when null.
- Produces (`adminBodies.ts`): `MAX_BODY_MD = 200_000`, `MAX_DATA_CHARS = 200_000`; `saveDraftBodySchema` (`{ data: z.record(z.string(), z.unknown()), at most `MAX_DATA_CHARS` characters as JSON, bodyMd: z.string().max(MAX_BODY_MD).optional(), base: z.number().int().nonnegative().nullable(), basePublishedAt: z.number().int().nonnegative().nullable() }`, strict; both required); `createBodySchema` (`{ title: z.string().min(1).max(200) }`, strict); `previewBodySchema` (`{ bodyMd: z.string().max(MAX_BODY_MD) }`, strict); `publishBodySchema` (`{ base: z.number().int().nonnegative().nullable() }`, strict, required). Routes read bodies with `readValidatedBody(event, schema.safeParse)` and answer 400 `{ issues }` on failure.
- Routes (thin: ref, body, `useDb`, repo call, status mapping):
  - `GET /api/admin/items` -> `AdminLists`; `GET /api/admin/items/<ref>` -> `EditableItem` or 404
  - `POST /api/admin/items/<work|writing>/<slug>` body `{ title }` -> 201 `EditableItem`; `exists` 409; a singleton ref 404
  - `DELETE /api/admin/items/<work|writing>/<slug>` -> `{ ok: true, purge }`; purges only when `wasPublished`; not found 404
  - `PUT /api/admin/draft/<ref>` body `SaveDraftInput` -> `SaveDraftResult` (conflict 409, not-found 404)
  - `DELETE /api/admin/draft/<ref>?base=<stamp>` -> `{ ok: true }`; `base` is a required query parameter (`null` or a non-negative integer, anything else 400); `conflict` and `never-published` 409; not found 404
  - `POST /api/admin/publish/<ref>` body `{ base }`, the draft stamp the editor last saw -> `publish(db, ref, now, base)`, which answers `conflict` when the row's stamp is not `base` (nothing is published), then on success `purgeSiteCache(env)`; `PublishResponse` with `purge` `ok`, `not-configured` or `failed` (a failed purge never fails the publish). `not-found` 404, `no-draft` 409 (it wins over a stale `base`), `conflict` 409, `invalid` 422 `{ issues }`.
  - `POST /api/admin/preview` body `{ bodyMd }` -> `MinimarkBody` from `renderMarkdown` (the publish renderer, so the preview equals the published output); Markdown that cannot be rendered is 422 `{ issues: [{ path: ["bodyMd"], message }] }`.
  - `POST /api/admin/purge` -> `{ purge: "ok" | "not-configured" | "failed" }`: runs the cache purge again, for when a publish or delete reported that it failed.
  - `renderMarkdown` never reads front matter (a leading newline is added before parsing, so a body that starts with `---` renders as typed) and has no MDC component syntax (`remark-mdc` is off: `::block`, `:inline`, `{attrs}` and `{{ binding }}` stay literal text, so no stored body can name a component or a binding). Raw HTML in a body is not supported: a remark step turns every `html` node (tags, comments, unclosed tags) into the literal text the author typed, in a paragraph of its own at block level, so no tag, attribute, `id` or `name` from a body reaches the page; Markdown between inline tags still works. `rehype-sanitize` stays behind it as a backstop, before the highlighter: the library's default schema without `id` and `name`, plus `rel`/`target` from the external-links plugin, `tel:` links, the `pre`/`code` props the fence handler sets, and the footnote ids remark-rehype generates (`user-content-fn-*` and `user-content-fnref-*` with any label, `footnote-label`). `rehype-raw` stays on only because it normalises the tree the way the imported bodies were (line breaks, task lists, footnotes). Heading ids come from the heading text and stay as they are, except `__nuxt`, `teleports` and `main`, which become `<id>-section` (in the toc too). A second remark step bounds fence highlight ranges to the fence's own lines before the fence handler expands them. It reads the same joined `lang` and `meta` string as the handler and reads numbers the same way, so a range split by a space (`ts{1- 9999999999}`) is bounded too; braces that already fit, or are not a range (`[{slug}.ts]`), stay as typed. Every input either resolves or rejects with `MarkdownError` (plain message, no MDC wording; only the error's name is logged, never the body): the tree depth is limited to `MAX_DEPTH = 100` in the first rehype step, and a guard around the compiler turns a throw there into a rejection instead of an unhandled one. `bodyMd` is stored as typed. `publish()` answers `invalid` with a `bodyMd` issue when the render fails (422, no purge).
  - The purge request has a 10 second timeout (`PURGE_TIMEOUT_MS`; a timeout is `failed`). Publish, delete and `/purge` pass the purge promise to the Worker's `event.waitUntil` (when it exists) and still await it.

- [ ] **Step 1: Write the failing tests.**
  - `contentRefParam.test.ts`: `it.each(["about", "site", "resume", "work/01-jump", "writing/2026-01-01-hello"])("parses %s")`; `it.each(["work", "about/x", "work/01-JUMP", "work/a/b", "posts/x", "", "work/" + "x".repeat(101)])("rejects %s")`.
  - `adminBodies.test.ts`: `"rejects unknown keys"`; `"rejects a bodyMd over 200000 characters"`; `"accepts base null"`; `"rejects data that is an array"`; `"rejects data over 200000 characters of JSON"`; `"requires base and basePublishedAt"`. `markdown.test.ts`: both leading-`---` bodies render in full (also with CRLF), a render failure is a `MarkdownError` and every input settles (nested `>` at 50, 101, 2000, 2500 and 5000, the `:href` body, the compile guard forced to throw), raw HTML comes out exactly as typed and creates no element (underscore tag names, `script` to `form`, `v-bind`, `v-model:style`, `class`, `style`, ids and names, comments, unclosed tags; in a block, a sentence, a quote, a list item, a footnote, a heading, a link and a table cell; 5000 nested tags), Markdown between tags still renders, `javascript:` and `data:` links are dropped, tables, task lists, heading ids and fences are kept, footnote links resolve both ways for labels with punctuation, a non-ASCII label and a note referenced twice, MDC-looking text is literal, `teleports`, `__nuxt` and `main` headings get another id, and highlight ranges are bounded (1e7, 3e9, split by a space, hex and exponent forms, reversed, zero, 50,000 ranges) while groups that fit and filenames with braces are unchanged. `ContentBodyRendered.test.ts` (component test) checks that `ContentBody` really renders the iframe, overlay and id cases as text with no element for them, and no block inside a paragraph; each case also checks that safe text from the same body is rendered. `adminPublishRoute.test.ts`: 422 on `bodyMd` with no purge request, and `waitUntil` receives the purge promise. `adminPreviewRoute.test.ts`: 422 on `bodyMd`. `adminPurgeRoute.test.ts`: the three purge results and `waitUntil`. `purgeSiteCache.test.ts`: the timeout signal and a request that never answers ends as `failed`. `publish.test.ts` gains a test that a stale `base` is a conflict and publishes nothing.
  - `adminPublishRoute.test.ts` (handler with a test D1 env and a stub purge fetcher): `"publishes, then purges, and the post is in listPosts"`; `"reports purge not-configured without failing"`; `"422 with issues for an invalid draft and no purge request"`.
  - `tests/e2e/admin/api.spec.ts` (signed in, CSRF header from `GET /api/admin/session`): `"create, save and publish a post makes it live on the next request"` (POST `items/writing/2099-01-01-e2e-live`, PUT a draft whose body has a `ts` code fence, POST publish; then `GET /writing/2099-01-01-e2e-live` in a fresh cookie-less context shows the title and a highlighted `pre`); `"a new post is invisible until published"` (404 page, absent from `/api/content/writing`, `/feed.xml`, `/sitemap.xml`); `"discarding a draft leaves the live page unchanged"`; `"a stale base gets 409"`; `"a stale discard gets 409"`; `"a stale publish gets 409 and leaves the live page unchanged"`; `"a draft whose Markdown cannot render is 422 on publish and nothing goes live"`; `"POST /api/admin/purge reports the purge result and needs the CSRF token"`; `"a post with literal HTML and a footnote renders and hydrates without a mismatch"` (publishes `<div id="__NUXT_DATA__">` with junk text among others, and checks in a browser that the tags show as typed, both footnote links have a target and no hydration warning is logged); `"a fresh read bypasses the edge copy that a plain read keeps serving"` (public reads in the spec send an `Authorization` header so the edge cache neither serves nor stores them, and check `x-edge-cache` is absent); `"a save from a tab opened before another publish gets 409"`; `"PUT without x-csrf-token is 403"`; `"every admin API response is private, no-store"`.
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/server/contentRefParam.test.ts tests/server/adminBodies.test.ts tests/server/adminPublishRoute.test.ts` - Expected: FAIL.
- [ ] **Step 3: Implement** the utils and routes (`pnpm add rehype-sanitize` first: it is a runtime dependency of the Worker).
- [ ] **Step 4: Verify.** `pnpm exec vitest run tests/server`, `pnpm build` (Expected: no unresolved `#mdc-imports` or `#mdc-configs` warning or error), `pnpm test:e2e` - Expected: all pass; the publish e2e proves the bundled renderer works in the Worker.
- [ ] **Step 5: Commit.** `git commit -m "feat: add the admin content API with publish and purge"`

---

### Task 5: Image uploads to R2

**Files:**
- Create: `server/utils/media.ts`, `server/api/admin/media.post.ts`, `server/routes/media/[key].get.ts`, `tests/e2e/admin/media.spec.ts`, `tests/e2e/fixtures/pixel.png`
- Modify: `wrangler.toml` (`[[r2_buckets]] binding = "MEDIA"`, `bucket_name = "digitalseraph-vue-media"`, a one-line comment), `tests/server/testDb.ts` (or a sibling `tests/server/testR2.ts`: Miniflare with `r2Buckets: ["MEDIA"]`), `tests/unit/platformConfig.test.ts`
- Test: `tests/server/media.test.ts`, `tests/server/mediaRoutes.test.ts`

**Interfaces:**
- Produces (`media.ts`):
  - `MAX_UPLOAD_BYTES = 10 * 1024 * 1024`; `MEDIA_CACHE_CONTROL = "public, max-age=31536000, immutable"`; `MEDIA_KEY_PATTERN = /^[a-f0-9]{32}\.(png|jpg|gif|webp|avif)$/`
  - `type ImageType = "png" | "jpg" | "gif" | "webp" | "avif"`; `sniffImageType(bytes: Uint8Array): ImageType | null` from magic bytes (PNG `89 50 4E 47 0D 0A 1A 0A`; JPEG `FF D8 FF`; GIF `GIF87a`/`GIF89a`; WebP `RIFF....WEBP`; AVIF `ftyp` box with brand `avif` or `avis`). The client's `Content-Type` is ignored. SVG is never accepted (same-origin script risk).
  - `CONTENT_TYPES: Record<ImageType, string>`
  - `mediaKey(bytes: Uint8Array, type: ImageType): Promise<string>` - first 32 hex chars of SHA-256 plus `.<type>`, so identical files share a key and the URL is immutable.
- `POST /api/admin/media` (raw body, the file bytes): `content-length` over the limit 413 before reading; read with `readRawBody(event, false)`; empty or over the limit 413; unknown type 415; `MEDIA.put(key, bytes, { httpMetadata: { contentType, cacheControl: MEDIA_CACHE_CONTROL } })`; returns `UploadResult` `{ key, url: "/media/<key>" }`. Missing binding 500 `R2 binding MEDIA is missing`.
- `GET /media/<key>`: key not matching `MEDIA_KEY_PATTERN` 404 before any R2 call; missing object 404; else the body stream with `writeHttpMetadata`, `etag`, `cache-control: MEDIA_CACHE_CONTROL`, `x-content-type-options: nosniff`. A stream body is skipped by the edge-cache plugin (`serializeBody` returns undefined), so it never rewrites these headers; browsers keep it a year. Images are public once uploaded, drafts included; keys are unguessable hashes. Nothing deletes R2 objects (out of scope).

- [ ] **Step 1: Write the failing tests.**
  - `media.test.ts`: `it.each` over a real header for each type (`"sniffs %s"`); `"rejects svg, html and a png extension on text"`; `"rejects an empty file"`; `"mediaKey is stable and matches MEDIA_KEY_PATTERN"`.
  - `mediaRoutes.test.ts` (Miniflare R2): `"stores a png and serves it with immutable cache-control"`; `"415 for svg and nothing is stored"` (bucket `list()` empty); `"413 for 10 MiB plus one byte"`; `it.each(["../x.png", "ABC.png", "x.svg"])("GET /media/%s is 404 without an R2 call")`.
  - `platformConfig.test.ts`: `"binds the MEDIA R2 bucket"`.
  - `tests/e2e/admin/media.spec.ts`: `"uploads pixel.png and serves it back"`; `"an svg upload is 415"`.
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/server/media.test.ts tests/server/mediaRoutes.test.ts tests/unit/platformConfig.test.ts` - Expected: FAIL.
- [ ] **Step 3: Implement** the util, routes and binding. `wrangler dev` simulates the bucket locally; nothing remote is created.
- [ ] **Step 4: Verify.** `pnpm exec vitest run tests/server`, `pnpm build`, `pnpm test:e2e` - Expected: pass.
- [ ] **Step 5: Commit.** `git commit -m "feat: upload editor images to R2 and serve them from /media"`

---

### Task 6: Admin design and shell outside the theme system

Design first: invoke the `frontend-design:frontend-design` and `taste-skill:design-taste-frontend` skills before writing CSS, and follow them within these limits: the site's own palette and fonts only (default theme tokens), a tool for one person (dense, calm, no marketing flourishes), dark and light from the site's `data-theme`.

**Files:**
- Create: `app/assets/css/admin.css`, `app/components/admin/AdminShell.vue`, `app/components/admin/AdminStatus.vue`, `app/utils/admin/adminPath.ts`, `app/pages/admin/index.vue` (placeholder list heading only; Task 11 fills it), `tests/e2e/admin/shell.spec.ts`
- Modify: `app/assets/css/tokens.css` (add `--danger` and `--warning` for dark and light, each at least 4.5:1 on `--canvas` and `--canvas-raised`, contrast noted in a comment like the `--accent` one), `app/app.vue` (admin routes render `<NuxtPage />` alone and skip the three data holders), `app/plugins/theme.ts` (returns at once on admin paths), `nuxt.config.ts` (`routeRules["/admin/**"] = { ssr: false }`; `"/admin"` too), `tests/unit/themeBoundaries.test.ts` (pages under `app/pages/admin/` are exempt from the ThemedView-only rule but must not import theme-only components or `~/themes/*/`, except `app/pages/admin/preview.vue`, which may use `ThemedView`)
- Test: `tests/unit/adminPath.test.ts`, `tests/component/AdminShell.test.ts`

**Design decisions to write into `admin.css` (header comment, five lines at most):**
- Tokens scoped by `:root[data-admin]`, all mapped from the site tokens: `--admin-bg: var(--canvas)`, `--admin-panel: var(--canvas-raised)`, `--admin-line: var(--line)`, `--admin-text: var(--text)`, `--admin-muted: var(--text-muted)`, `--admin-accent: var(--accent)`, `--admin-danger: var(--danger)`, `--admin-warning: var(--warning)`, `--admin-focus: var(--accent)`. Type: `--font-display` for headings, `--font-mono` for labels, status and the editor; body text `--text-body`, labels `--text-label`.
- Layout: a top bar (site name, section links Work, Writing, About, Resume, Site, the save status, mode toggle, Sign out), then the page. Editor pages are two columns at >= 1100px (form or editor left, preview right, preview column resizable is out of scope); stacked below that, preview after the editor.
- Focus: every interactive element shows a 2px `--admin-focus` outline (the site's `*:focus-visible` rule already does; do not remove outlines). Hit targets at least 32px. Motion: only opacity and colour transitions under 150ms, none under `prefers-reduced-motion`.

**Interfaces:**
- Produces: `isAdminPath(path: string): boolean` (`/admin` and below, case-insensitive, after collapsing slashes); `isPreviewPath(path: string): boolean` (`/admin/preview`).
- `AdminShell.vue`: default slot for the page, named slot `status`; on mount removes `THEME_PENDING_CLASS` and calls `useThemeStore().init()` (reads the stored mode); `useHead({ htmlAttrs: { "data-admin": "" }, title: "Admin - digitalseraph", meta: [{ name: "robots", content: "noindex, nofollow" }] })`; imports `~/assets/css/admin.css`. Skip link "Skip to content" to `#admin-main`.
- `AdminStatus.vue`: prop `state: "saved" | "unsaved" | "failed" | "conflict"`; renders exactly `Saved`, `Unsaved changes`, `Save failed`, `Changed elsewhere - reload` in a `role="status"` `aria-live="polite"` element; `failed` and `conflict` use `--admin-danger` text plus an icon-free text label (colour is never the only signal).
- `app.vue` and `theme.ts` read the path with `useRequestURL().pathname` (works before the router resolves).

- [ ] **Step 1: Write the failing tests.**
  - `adminPath.test.ts`: `it.each(["/admin", "/admin/work/x", "/ADMIN", "//admin/"])("%s is admin")`; `it.each(["/", "/administrator", "/work/admin"])("%s is not")`.
  - `AdminShell.test.ts`: `"removes theme-pending on mount"`; `"renders the skip link and the status slot"`.
  - `themeBoundaries.test.ts`: existing tests pass with the admin exemption; new `"admin pages import no theme views"`.
  - `shell.spec.ts` (signed in): `"/admin is visible within 500 ms with a stored living-type theme"` (`localStorage` `ds-theme-name` = `living-type` via `storageState`; `#__nuxt` visible and `html` has no `theme-pending` within 500 ms); `"/admin has no axe violations in dark and light"` (`@axe-core/playwright`, as `a11y.spec.ts` does); `"the public home page is unchanged"` (the existing `a11y.spec.ts` and `smoke.spec.ts` still pass; no admin CSS in `/` responses: no `data-admin` attribute and no `admin` stylesheet link).
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/unit/adminPath.test.ts tests/component/AdminShell.test.ts tests/unit/themeBoundaries.test.ts` - Expected: FAIL.
- [ ] **Step 3: Implement** the tokens, CSS, components and wiring.
- [ ] **Step 4: Verify.** `pnpm test:unit`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test:e2e`, then `node scripts/check-route-budget.mjs` the way CI runs it (Lighthouse job) - Expected: all pass; the `/` JS budget unchanged (admin code is in admin route chunks only).
- [ ] **Step 5: Commit.** `git commit -m "feat: add the admin shell and its design"`

---

### Task 7: Forms generated from the zod schemas

**Files:**
- Create: `app/utils/admin/schemaFields.ts`, `app/utils/admin/issues.ts`, `app/components/admin/AdminForm.vue`, `app/components/admin/AdminField.vue`, `app/components/admin/AdminStringList.vue`, `app/components/admin/AdminObjectList.vue`
- Test: `tests/unit/schemaFields.test.ts`, `tests/unit/issues.test.ts`, `tests/component/AdminForm.test.ts`

**Interfaces:**
- Produces (`schemaFields.ts`):
  - `type FieldKind = "text" | "textarea" | "number" | "date" | "boolean" | "select" | "stringList" | "objectList" | "object"`
  - `type FieldNode = { key: string; path: (string | number)[]; label: string; kind: FieldKind; optional: boolean; options?: readonly string[]; fields?: FieldNode[] /* object, objectList item */ }`
  - `describeSchema(schema: z.ZodObject, hints?: FieldHints): FieldNode[]` - walks `def.type`: string to `text`, number to `number`, boolean to `boolean`, enum to `select` with `.options`, array of string to `stringList`, array of object to `objectList`, object to `object`; `optional` and `default` unwrap and mark `optional`. Throws `Unsupported schema type <type> at <path>` for anything else, so a new schema field fails a test, not the UI.
  - `type FieldHints = Record<string, Partial<Pick<FieldNode, "kind" | "label">>>` keyed by dotted path with `[]` for list items; `FIELD_HINTS: Record<ContentType, FieldHints>`: `writing.date` is `date`; `about.summary`, `work.summary`, `writing.excerpt`, `resume.summary` and `resume.experience[].bullets` items are `textarea`; `site.board` label `Departures board`.
  - `labelFor(key: string): string` - camelCase to sentence case (`bodyMd` -> `Body md`), unless hinted.
  - `emptyValue(node: FieldNode): unknown` - the value a new list item starts with (`""`, `0` is not used: numbers start `undefined`, booleans `false`, objects built field by field).
- Produces (`issues.ts`): `issuesByPath(issues: Issue[]): Record<string, string[]>` keyed by `path.join(".")`; `toIssues(zodIssues): Issue[]`.
- `AdminForm.vue`: props `schema: z.ZodObject`, `type: ContentType`, `modelValue: Record<string, unknown>`, `issues: Issue[]`; emits `update:modelValue` with a new object (never mutates the prop). Validates on every change with `schema.safeParse` and merges those issues with the server's; emits `valid: boolean`.
- `AdminField.vue`: one control per kind with a visible `<label for>`; the field's errors render under it in an element referenced by `aria-describedby`, with `aria-invalid="true"`. Text values are emitted untrimmed. Number: empty input emits `undefined`; a non-number keeps the raw text visible and shows the schema error. Date: `<input type="date">` emitting `YYYY-MM-DD`. Select: `<select>` over `options`.
- `AdminStringList.vue` / `AdminObjectList.vue`: Add, Remove (with the item's label in its accessible name, e.g. `Remove bullet 3`), Move up / Move down buttons (disabled at the ends), and native drag handles (`draggable="true"` on the handle, `dragstart`/`dragover`/`drop` reorder by index). After a move or remove, focus stays on the moved item's handle or the next item. Reorders emit a new array.

- [ ] **Step 1: Write the failing tests.**
  - `schemaFields.test.ts`: `"describes every content schema without throwing"` (`it.each` over the five schemas with `FIELD_HINTS`); `"writing.date is a date field"`; `"site.theme is a select over THEME_IDS"`; `"resume.experience is an object list whose bullets are a textarea string list"`; `"work.cover is optional text"`; `"throws on an unsupported type"` (`z.object({ x: z.union([z.string(), z.number()]) })`).
  - `issues.test.ts`: `"groups issues by dotted path"` (`["experience", 0, "role"]` -> `"experience.0.role"`).
  - `AdminForm.test.ts` (`@vue/test-utils`): `"shows the date error under the date field"` (`2026-1-2` -> `date must be YYYY-MM-DD` inside the element named by the input's `aria-describedby`); `"does not trim typed text"` (`"  spaced  "` emitted as is); `"adds, moves and removes a stack item without mutating the prop"`; `"move up is disabled on the first item"`; `"emits valid false while a required field is empty"`.
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/unit/schemaFields.test.ts tests/unit/issues.test.ts tests/component/AdminForm.test.ts` - Expected: FAIL.
- [ ] **Step 3: Implement** the utils and components (styles from `admin.css` classes; no colour literals).
- [ ] **Step 4: Verify.** `pnpm test:unit --coverage`, `pnpm lint` - Expected: pass; `app/utils/admin/*` at or above 80% lines.
- [ ] **Step 5: Commit.** `git commit -m "feat: generate admin forms from the content schemas"`

---

### Task 8: Admin API client and autosave

**Files:**
- Create: `app/composables/useAdminApi.ts`, `app/composables/useAutosave.ts`
- Test: `tests/unit/useAdminApi.test.ts`, `tests/unit/useAutosave.test.ts`

**Interfaces:**
- Consumes: `shared/types/admin.ts` (Task 3), the routes (Tasks 2, 4, 5).
- Produces (`useAdminApi.ts`): `useAdminApi()` returning `{ session(): Promise<AdminSessionInfo>; lists(): Promise<AdminLists>; item(ref: ContentRef): Promise<EditableItem>; create(type: "work" | "writing", slug: string, title: string): Promise<EditableItem>; remove(type, slug): Promise<void>; saveDraft(ref, input: SaveDraftInput): Promise<SaveDraftResult>; discard(ref, base: number | null): Promise<"ok" | "conflict">; purge(): Promise<{ purge: "ok" | "not-configured" | "failed" }>; publish(ref, base: number | null): Promise<PublishResponse | { ok: false; status: number; issues?: Issue[] }>; preview(bodyMd: string): Promise<MinimarkBody | { ok: false; issues: Issue[] }>; upload(file: Blob): Promise<UploadResult>; signOut(): Promise<void> }`. Holds `AdminSessionInfo` in `useState("admin-session")`, fetched once; sends `x-csrf-token` on every non-GET. A 401 from any call does `window.location.assign("/admin/auth/login?redirect=" + <current path>)`. A 409 on `saveDraft` resolves `{ ok: false, reason: "conflict" }` and a 409 on `discard` resolves `"conflict"` (neither throws). `refPath(ref: ContentRef): string` exported for routes and tests (`about`, `work/<slug>`).
- Produces (`useAutosave.ts`): `useAutosave<T>(save: (value: T) => Promise<"saved" | "conflict">, opts?: { delayMs?: number }): { state: Ref<"saved" | "unsaved" | "failed" | "conflict">; schedule(value: T): void; flush(): Promise<boolean> }`. `AUTOSAVE_DELAY_MS = 800`. One save in flight at a time; edits during a save queue the latest value only; a rejected save sets `failed` and the next edit or `flush()` retries; `conflict` is terminal until reload (no more saves). While `unsaved` or `failed`, a `beforeunload` listener asks before leaving (removed when `saved` and on unmount). `flush()` resolves `true` only when everything is saved.

- [ ] **Step 1: Write the failing tests.**
  - `useAdminApi.test.ts` (`registerEndpoint` from `@nuxt/test-utils/runtime`): `"sends the csrf token on PUT"`; `"fetches the session once"`; `"redirects to sign-in on 401"` (spy on `window.location.assign`); `"resolves a 409 save as conflict"`; `"resolves a 409 discard as conflict"`; `"reports a 422 preview as issues instead of throwing"`; `"purge posts to /api/admin/purge"`; `"refPath maps refs to paths"`.
  - `useAutosave.test.ts` (fake timers): `"saves 800 ms after the last edit, once"`; `"is unsaved while waiting and saved after"`; `"queues only the latest value during a save"`; `"marks failed and retries on the next edit"`; `"stops saving after a conflict"`; `"flush saves at once and resolves true"`; `"warns on beforeunload while unsaved"`.
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/unit/useAdminApi.test.ts tests/unit/useAutosave.test.ts` - Expected: FAIL.
- [ ] **Step 3: Implement** both composables.
- [ ] **Step 4: Verify.** `pnpm test:unit --coverage` - Expected: pass; both files at or above 80% lines.
- [ ] **Step 5: Commit.** `git commit -m "feat: add the admin API client and autosave"`

---

### Task 9: CodeMirror prose editor with image paste and drop

**Files:**
- Create: `app/utils/admin/markdownCommands.ts`, `app/utils/admin/editorTheme.ts`, `app/utils/admin/imageInsert.ts`, `app/components/admin/MarkdownEditor.vue`
- Modify: `package.json` (deps `@codemirror/state`, `@codemirror/view`, `@codemirror/commands`, `@codemirror/language`, `@codemirror/lang-markdown`, `@codemirror/search`, `@lezer/highlight` at the versions in the rulings, caret ranges)
- Test: `tests/unit/markdownCommands.test.ts`, `tests/unit/imageInsert.test.ts`

**Interfaces:**
- Produces (`markdownCommands.ts`, pure over `EditorState`, each returns a `TransactionSpec` or null):
  - `toggleWrap(state: EditorState, marker: "**" | "*" | "`"): TransactionSpec` - wraps each selection range; unwraps when the range is already wrapped; an empty range inserts the pair with the cursor between.
  - `insertLink(state): TransactionSpec` - `[selection](url)` with `url` selected; empty selection gives `[](url)` with the cursor in the brackets.
  - `setHeading(state, level: 1 | 2 | 3): TransactionSpec` - sets or replaces the `#` prefix of each selected line; the same level again removes it.
  - `MARKDOWN_KEYMAP: KeyBinding[]` - `Mod-b` bold, `Mod-i` italic, `Mod-k` link, `Mod-e` inline code, `Mod-Alt-1..3` headings; each `run` dispatches the spec and returns true.
- Produces (`editorTheme.ts`): `adminEditorTheme: Extension` (`EditorView.theme` with only `var(--admin-*)` / `var(--font-mono)` values; follows dark and light through the CSS variables, so no reconfigure on mode change) and `adminHighlight: Extension` (`syntaxHighlighting(HighlightStyle.define([...]))` for headings, emphasis, strong, links, code, quotes, lists in token colours).
- Produces (`imageInsert.ts`): `imageFiles(data: DataTransfer | null): File[]` (images only, by `type` starting `image/`; the server sniffs anyway); `uploadPlaceholder(name: string, id: string): string` -> `![Uploading <name>](#upload-<id>)`; `imageMarkdown(alt: string, url: string): string` -> `![<alt>](<url>)` with `alt` the file name without extension, `]` and `[` escaped.
- `MarkdownEditor.vue`: props `modelValue: string`, `label: string`; emits `update:modelValue` with `view.state.doc.toString()`; `upload: (file: File) => Promise<UploadResult>` prop. Creates the view in `onMounted` with dynamic imports (client only), extensions: `history()`, `keymap.of([...MARKDOWN_KEYMAP, ...searchKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab])`, `search({ top: true })`, `markdown()`, `EditorView.lineWrapping`, `adminEditorTheme`, `adminHighlight`, `EditorView.contentAttributes.of({ "aria-label": label })`, and `EditorView.domEventHandlers({ paste, drop })` that, for image files, inserts the placeholder at the cursor (or drop position), awaits `upload`, then replaces the placeholder with `imageMarkdown`, or removes it and emits `upload-error` with the server's message. An external `modelValue` change (load, discard) replaces the doc only when it differs from the current doc, so typing never resets the cursor. Destroys the view on unmount. A toolbar above it has buttons for bold, italic, link, code and H1 to H3, each with an accessible name and the shortcut in its `title`.

- [ ] **Step 1: Write the failing tests.**
  - `markdownCommands.test.ts` (apply the spec with `state.update(spec).state`): `"bold wraps the selection"` (`hello` -> `**hello**`, selection still covers `hello`); `"bold again unwraps"`; `"bold on an empty selection puts the cursor between markers"`; `"wraps every range of a multi-selection"`; `"link selects url"`; `"heading 2 replaces an existing heading 3"`; `"heading 2 on a heading 2 removes it"`; `"commands never touch text outside the selection"` (the rest of a doc with tabs and trailing spaces is unchanged).
  - `imageInsert.test.ts`: `"imageMarkdown escapes brackets in the alt text"`; `"imageFiles keeps only images"`.
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/unit/markdownCommands.test.ts tests/unit/imageInsert.test.ts` - Expected: FAIL.
- [ ] **Step 3: Install and implement.** `pnpm add @codemirror/state @codemirror/view @codemirror/commands @codemirror/language @codemirror/lang-markdown @codemirror/search @lezer/highlight`, then the modules and component.
- [ ] **Step 4: Verify.** `pnpm test:unit`, `pnpm typecheck`, `pnpm lint`, `pnpm build` - Expected: pass; no CodeMirror module in the chunks that `/` loads (`scripts/check-route-budget.mjs` as in Task 6 passes).
- [ ] **Step 5: Commit.** `git commit -m "feat: add the CodeMirror Markdown editor with image upload"`

---

### Task 10: Live preview in a chosen theme

**Files:**
- Create: `app/composables/useDraftPreview.ts`, `app/utils/admin/previewProps.ts`, `app/pages/admin/preview.vue`, `app/components/admin/PreviewPane.vue`
- Test: `tests/unit/useDraftPreview.test.ts`, `tests/unit/previewProps.test.ts`, `tests/e2e/admin/preview.spec.ts`

**Interfaces:**
- Consumes: `useAdminApi().preview` (Task 8), `PreviewMessage` (Task 3), `preloadTheme`, `useThemeStore().activate`, `THEME_IDS`.
- Produces (`useDraftPreview.ts`): `useDraftPreview(bodyMd: Ref<string>, render: (md: string) => Promise<MinimarkBody | { ok: false; issues: Issue[] }>, opts?: { delayMs?: number }): { body: Ref<MinimarkBody | null>; error: Ref<string | null> }` - `PREVIEW_DELAY_MS = 300`; renders after typing pauses; a response for an older value is dropped (sequence number); a failure keeps the last body and sets `error`; a preview that answers `{ ok: false, issues }` is a failure whose `error` is the first issue's message.
- Produces (`previewProps.ts`): `previewProps(ref: ContentRef, data: Record<string, unknown>, body: MinimarkBody, lastValid: Record<string, unknown> | null): { view: PreviewView; props: Record<string, unknown> } | null` - writing -> `post` with `{ post: { ...data, id, stem: "writing/<slug>", body } }`, work -> `workDetail` with `{ project: {...} }`, about -> `about` with `{ about: { ...data, body } }`; uses `data` when the type's schema parses it (parsed output, so defaults apply), else `lastValid`, else null (the pane shows "The preview appears once the required fields are filled"). When `error` is set the pane shows it above the preview and keeps the last good render.
- `PreviewPane.vue`: props `contentRef: ContentRef`, `data`, `body`; a theme `<select>` (THEME_IDS, default the D1 site theme from `/api/content/site`) and a Dark / Light switch, both local to the pane; an `<iframe src="/admin/preview" title="Preview">`; posts `PreviewMessage` to `iframe.contentWindow` with `targetOrigin = location.origin` after the iframe's `ready`, and on every change.
- `app/pages/admin/preview.vue`: accepts `message` events only when `event.origin === location.origin && event.source === window.parent`; on `preview`: `await preloadTheme(theme)`, `store.activate(theme)`, set `store.mode` then `store.apply()` (no storage writes), then renders `<ThemedView name="layout"><ThemedView :name="view" v-bind="props" /></ThemedView>`. Posts `{ type: "ready" }` to the parent on mount. Removes `THEME_PENDING_CLASS` on mount. A capture-phase click listener prevents navigation from links inside the preview.

- [ ] **Step 1: Write the failing tests.**
  - `useDraftPreview.test.ts` (fake timers): `"renders 300 ms after the last change"`; `"drops a stale response"` (first render resolves after the second); `"keeps the last body on failure and sets error"`.
  - `previewProps.test.ts`: `"builds post props with stem writing/<slug>"`; `"falls back to the last valid data when the draft is invalid"`; `"returns null with no valid data"`.
  - `preview.spec.ts` (signed in, on an item created by the spec): `"typing a heading shows it in the preview"` (type `## Preview check` into the editor; the iframe's `h2` reads `Preview check` within 2 s); `"switching the preview to departures-board renders that theme"` (iframe `html[data-theme-name="departures-board"]`); `"the preview never changes the stored theme"` (`localStorage` `ds-theme-name` and `ds-theme` in the top page equal their values before); `"a message from another origin is ignored"` (post from a `data:` iframe; preview content unchanged).
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/unit/useDraftPreview.test.ts tests/unit/previewProps.test.ts` - Expected: FAIL.
- [ ] **Step 3: Implement** the composable, util, page and pane. The editor page that hosts the pane comes in Task 11; the e2e runs after that task, so mark `preview.spec.ts` `test.fixme` here and remove the `fixme` in Task 11.
- [ ] **Step 4: Verify.** `pnpm test:unit`, `pnpm typecheck`, `pnpm lint` - Expected: pass.
- [ ] **Step 5: Commit.** `git commit -m "feat: add the live themed preview"`

---

### Task 11: Admin screens (lists, editors, settings, publish, discard, create, delete)

**Files:**
- Create: `app/components/admin/AdminItemList.vue`, `app/components/admin/AdminEditor.vue`, `app/components/admin/AdminNewItem.vue`, `app/components/admin/AdminConfirm.vue`, `app/utils/admin/slugify.ts`, `app/pages/admin/work/[slug].vue`, `app/pages/admin/writing/[slug].vue`, `app/pages/admin/about.vue`, `app/pages/admin/resume.vue`, `app/pages/admin/site.vue`, `tests/e2e/admin/editor.spec.ts`
- Modify: `app/pages/admin/index.vue`, `tests/e2e/admin/preview.spec.ts` (remove `fixme`), `tests/e2e/admin/guard.spec.ts` (signed-in 200 on `/admin`)
- Test: `tests/unit/slugify.test.ts`, `tests/component/AdminEditor.test.ts`

**Interfaces:**
- Consumes: Tasks 6-10.
- `index.vue`: inside `AdminShell`, three sections: Work and Writing (`AdminItemList` each: title, status `Draft` / `Published` / `Published, with changes`, date, a link to the editor) with a "New project" / "New post" button (`AdminNewItem`), and Pages (About, Resume, Site settings links).
- `AdminNewItem.vue`: a dialog (`<dialog>` with `showModal`, labelled, Escape closes, focus returns to the opener) asking for a title; the slug field is prefilled and editable: writing `<today YYYY-MM-DD>-<slugify(title)>`, work `slugify(title)`; validated against the same pattern as the server; 409 shows "That slug is taken". On success navigates to the editor.
- `slugify(title: string): string` - lowercase ASCII, non-alphanumerics to single `-`, trimmed of `-`, cut to 80 characters.
- `AdminEditor.vue`: prop `contentRef: ContentRef` (not `ref`, which Vue reserves). Loads `item(ref)` once; holds `data` and `bodyMd` locally; `AdminForm` for the type's schema (from `#shared/schemas`); `MarkdownEditor` and `PreviewPane` for about, work and writing; `useAutosave` saving `{ data, bodyMd, base, basePublishedAt }` and updating `base` from each result; after its own publish it sets `base` to null and `basePublishedAt` to the response's `publishedAt`; `AdminStatus` in the shell's status slot. `Mod-s` flushes the save (prevents the browser dialog). Buttons:
  - Publish: disabled while the form is invalid or the state is `conflict`; flushes first, then publishes with the `base` it holds after that flush; success shows `Published` with the time, and when `purge !== "ok"` also `Published, but the cache was not cleared: visitors may see the old page until the next purge (see the admin runbook).` with a "Clear the cache again" button that calls `purge()` and shows its result (the same warning and button after a delete, on the page it returns to); 422 shows the issues under the fields (an issue on `bodyMd` shows next to the Markdown editor); 409 shows `Changed elsewhere - reload`.
  - Discard draft: shown only when `hasDraft && !neverPublished`; `AdminConfirm` first; then discards with the current `base`; a `conflict` shows `Changed elsewhere - reload`, otherwise it reloads the item.
  - Delete (work and writing only): `AdminConfirm` that requires typing the slug; then back to `/admin`.
- Page files are thin: build the ref from the route (`useRoute().params.slug`) and render `<AdminShell><AdminEditor :content-ref="..." /></AdminShell>`.
- `AdminConfirm.vue`: `<dialog>` with a message, optional "type to confirm" text, Cancel focused by default.

- [ ] **Step 1: Write the failing tests.**
  - `slugify.test.ts`: `"Hello, World!"` -> `hello-world`; accents dropped (`"Café déjà"` -> `cafe-deja`); `"---"` -> `""`; 200 characters cut to 80.
  - `AdminEditor.test.ts` (stub `useAdminApi`, `MarkdownEditor`, `PreviewPane`): `"publish is disabled while the draft is invalid"`; `"publish flushes the autosave first"`; `"shows the cache warning when purge is not ok"`; `"hides discard for a never-published post"`; `"delete needs the slug typed"`.
  - `editor.spec.ts` (signed in): `"create a post, write, see Saved, publish, and it is live"` (title, slug, CodeMirror typing, `Saved` in `role=status`, Publish, then the public page in a fresh context); `"bold shortcut wraps the selection"` (select a word, `ControlOrMeta+b`, the doc contains `**word**`); `"what was typed is saved exactly"` (type text with two trailing spaces and a tab, reload, the editor text is identical); `"editing the resume adds, reorders and removes an experience bullet with the keyboard only"`; `"site settings theme is a select and publishing it changes data-site-theme"` (the public `/` `html[data-site-theme]` in a fresh context; restore the value at the end); `"a stale tab shows Changed elsewhere - reload"` (two pages on the same item); `"pasting an image inserts a /media link"` (dispatch a paste with `pixel.png` via `page.evaluate` and `DataTransfer`); `"every admin screen has no axe violations"` (index, an editor, resume, site).
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/unit/slugify.test.ts tests/component/AdminEditor.test.ts` - Expected: FAIL.
- [ ] **Step 3: Implement** the components and pages.
- [ ] **Step 4: Verify.** `pnpm test:unit`, `pnpm exec vitest run tests/server`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test:e2e` - Expected: all pass, the preview spec included.
- [ ] **Step 5: Commit.** `git commit -m "feat: add the admin lists, editors and publish flow"`

---

### Task 12: Admin docs and repo instructions

**Files:**
- Create: `docs/runbooks/admin.md`
- Modify: `CLAUDE.md` (Admin section: `/admin` with GitHub sign-in, the five secrets, fail closed, `admin.md`; Conventions: admin components under `app/components/admin/`, admin utils under `app/utils/admin/`, the admin is outside the theme system and the exemption in `themeBoundaries.test.ts`; Commands: the `admin` Playwright project), `docs/runbooks/content-database.md` (purge now runs on every publish and delete; the `NUXT_STUDIO_*` paragraph points to `admin.md`; WAF section gets the new expression; drop the "Plan 2 note" section), `README.md` (admin section, local admin setup with `.dev.vars`)
- Test: `tests/unit/platformConfig.test.ts` (`"documents every admin secret"`: each `ADMIN_*` name appears in `.env.example` and `docs/runbooks/admin.md`)

**Runbook `docs/runbooks/admin.md` sections** (sentence case, no em dashes):
1. Overview: `/admin`, sign-in rule (id and email), session length, fail closed, what Publish, Discard and Delete do, autosave states.
2. GitHub OAuth app: the production app's callback `https://digitalseraph.com/admin/auth/callback`; a separate dev app with callback `http://127.0.0.1:3000/admin/auth/callback`; how to find the numeric user id (`gh api user --jq .id`).
3. Secrets: the five names, `wrangler secret put`, `openssl rand -base64 48` for the session secret; rotating the session secret signs out; `.dev.vars` for local runs.
4. Images: the R2 bucket, `/media/<key>`, limits and types, no deletion.
5. WAF: the rule expression and why `/api/admin/` is excluded.
6. Troubleshooting: 503 (read `[admin] disabled:` in `wrangler tail`), 403 at sign-in (wrong account or email not verified), "Sign-in expired" (callback reused; start again from `/admin`), publish shows the cache warning (purge secrets, `[purgeSiteCache]` log), "Changed elsewhere" (another tab saved; reload).

- [ ] **Step 1: Add the failing check** to `platformConfig.test.ts` as above.
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/unit/platformConfig.test.ts` - Expected: FAIL (runbook missing).
- [ ] **Step 3: Write** the runbook and the doc edits.
- [ ] **Step 4: Full verification.** `pnpm test:coverage`, `pnpm exec vitest run tests/server`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test:e2e`, `pnpm exec lhci autorun --config=lighthouserc.json` - Expected: all pass; coverage thresholds met; public pages' Lighthouse accessibility 1.0 and route budget unchanged.
- [ ] **Step 5: Commit.** `git commit -m "docs: add the admin runbook"`

---

### Task 13: Production cutover (each step needs David's yes)

No code. The executor prepares each command and stops before it. Order matters: the bucket and secrets must exist before the merge deploys a Worker that binds `MEDIA` and guards `/admin`.

- [ ] **Step 1 (David approves): create the R2 bucket.** If R2 is not yet enabled on the account, David enables it once in the dashboard (R2 Object Storage, free tier). Then `pnpm exec wrangler r2 bucket create digitalseraph-vue-media` - Expected: created. A deploy with the `MEDIA` binding fails without it.
- [ ] **Step 2 (David, in GitHub): OAuth app.** Recommended: reuse the existing Studio OAuth app (Studio is gone since plan 1, so nothing else uses it): rename it "digitalseraph admin", set the callback URL to `https://digitalseraph.com/admin/auth/callback`, generate a new client secret and delete the old one after Step 3. Reuse keeps the client id and avoids a second app; a fresh secret is needed anyway because Worker secrets cannot be read back. Also create a dev app with callback `http://127.0.0.1:3000/admin/auth/callback` for `.dev.vars` (optional).
- [ ] **Step 3 (David approves, types the values): new secrets.** `pnpm exec wrangler secret put ADMIN_GITHUB_CLIENT_ID` (the app's client id), `ADMIN_GITHUB_CLIENT_SECRET` (the new secret), `ADMIN_GITHUB_USER_ID` (`gh api user --jq .id`), `ADMIN_GITHUB_MODERATORS` (the same email as the old moderators secret), `ADMIN_SESSION_SECRET` (`openssl rand -base64 48`, new). The old `NUXT_STUDIO_AUTH_*` values are not migrated by copy: none can be read back, and the old session secret and client secret should not be reused.
- [ ] **Step 4: Confirm CI is green on the branch** (`gh pr checks`).
- [ ] **Step 5 (David approves): merge and push** to `master` (squash).
- [ ] **Step 6: Post-deploy checks.** Sign in at `https://digitalseraph.com/admin`; `curl -sI https://digitalseraph.com/admin` shows `cache-control: private, no-store` and a 302 to sign-in; edit and publish one real change; then `curl -sI` the changed page twice (first `x-edge-cache: MISS` with the change, then `HIT`); confirm `curl -s https://digitalseraph.com/api/content/site` reflects a site settings publish (carry-over: purge clears `/api/content/site` and the entries stored by SSR's internal fetches); upload one image and fetch its `/media/` URL.
- [ ] **Step 7 (David approves): WAF rule.** In the dashboard, change the rate-limit rule expression to `starts_with(http.request.uri.path, "/api/content/") or starts_with(http.request.uri.path, "/admin/auth/")` (20 requests per 10 s per IP, block 10 s, as today).
- [ ] **Step 8 (David approves): delete the old secrets** once Step 6 passes: `pnpm exec wrangler secret delete NUXT_STUDIO_AUTH_GITHUB_CLIENT_ID`, `..._CLIENT_SECRET`, `..._MODERATORS`, `NUXT_STUDIO_AUTH_SESSION_SECRET`.

---

## Self-review

- Spec coverage: `/admin` client-rendered outside the theme system (Task 6); GitHub sign-in limited to David, sealed http-only cookie, fail closed, safe redirects (Tasks 1-2); every admin request checked (Task 2 guard); list per content type, editor per item, site settings (Task 11); CodeMirror with Markdown, the five shortcut groups, search, dark and light tokens (Task 9); preview with the site's renderer in a chosen theme, debounced (Tasks 4, 10); forms from the zod schemas with every named field kind, add/remove/drag reorder and per-field errors (Task 7); autosave with the three plain states (Task 8, plus "Changed elsewhere"); Publish disabled while invalid, publish then purge, live on next request (Tasks 4, 11); Discard (Tasks 3, 4, 11); create and delete with new posts as drafts (Tasks 3, 4, 11); R2 upload on paste or drop, served with long cache headers (Tasks 5, 9); `no-store` and `noindex` (Tasks 2, 6); WAF on the sign-in path (Task 13); `NUXT_STUDIO_*` replaced by admin secrets (Task 13); admin runbook (Task 12). Carry-overs: no-store (2, 4), publish null guard (3), `#mdc-imports` bundle check (4), purge of `/api/content/site` (13), cookie keeps admin requests out of the edge cache (Global Constraints), WAF (13), CSP note (Global Constraints).
- Types: `AdminConfig`, `AdminSession`, `ContentRef`, `EditableItem`, `SaveDraftInput`/`SaveDraftResult`, `PublishResponse`, `UploadResult`, `PreviewMessage`, `Issue`, `FieldNode` are defined once (Tasks 1, 3, 7) and used with the same names later; `refPath` (Task 8) matches `parseContentRef` (Task 4).
- Review Focus lines each have a test: 1 in Task 2 (`adminGuard.test.ts`, `adminPaths.test.ts`), 2 in Tasks 6 and 10, 3 in Tasks 3 and 11, 4 in Task 5, 5 in Task 2 (`authRoutes.test.ts`).
