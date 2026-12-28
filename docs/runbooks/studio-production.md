# Studio production switch

Moves production from the static build (`pnpm install && pnpm generate`) to the Worker build (`pnpm install && pnpm build`) with Nuxt Studio at `/_studio`. Background: `docs/superpowers/specs/2026-12-27-studio-spike-findings.md`.

Never put secret values in a file, a commit or a chat. Type them at the `wrangler secret put` prompt.

## Order warning

Do the steps in this order: (1) OAuth app, (2) D1 database and id, (3) Worker secrets, (4) dashboard build command, then merge.

Do **not** merge `feat/admin-studio` into `master` until steps 2 and 3 are done and the build command is changed. Otherwise the auto-deploy builds with the all-zero placeholder D1 id.

Check in the Cloudflare dashboard whether Workers Builds builds non-production branches (preview builds). If it does, any branch push also builds, with the old dashboard build command and the placeholder id. Do step 2 (the D1 id) before the first push.

Local `master` lacks a Studio test commit (`57ce5bd`) and its revert (`1b082d7`) that exist on GitHub `master`. Before pushing, run `git fetch origin && git checkout master && git merge origin/master`. The net content change is zero.

## 1. Create the production GitHub OAuth app

GitHub, Settings, Developer settings, OAuth Apps, New OAuth App.

- Application name: `digitalseraph Studio`
- Homepage URL: `https://digitalseraph.com`
- Authorization callback URL: `https://digitalseraph.com/__nuxt_studio/auth/github`

Generate a client secret. Keep the client ID and secret for step 3.

## 2. Create the D1 database

```bash
pnpm exec wrangler d1 create digitalseraph-vue-content
```

Copy the `database_id` it prints. Edit `wrangler.toml` by hand: replace the placeholder `00000000-0000-0000-0000-000000000000` (`[[d1_databases]]`, binding `DB`).

Commit that change on `feat/admin-studio` (or in a PR into it). Do **not** open a PR to `master`: `master` still has the static `wrangler.toml`, and a merge there would auto-deploy.

No manual fill step: @nuxt/content fills the empty database on the first request.

## 3. Set the Worker secrets

The production Worker `digitalseraph-vue` already exists (it serves the static site), so the secrets can be set now. `secret put` on the live static Worker creates a new version of the current code, which is harmless.

Four secrets. Run each, then type the value at the prompt:

```bash
pnpm exec wrangler secret put NUXT_STUDIO_AUTH_GITHUB_CLIENT_ID
pnpm exec wrangler secret put NUXT_STUDIO_AUTH_GITHUB_CLIENT_SECRET
pnpm exec wrangler secret put NUXT_STUDIO_AUTH_GITHUB_MODERATORS
pnpm exec wrangler secret put NUXT_STUDIO_AUTH_SESSION_SECRET
```

- `..._MODERATORS`: your GitHub account email, `<your GitHub email>`. A comma-separated list is allowed.
- `..._SESSION_SECRET`: at least 32 random characters. Generate one with `openssl rand -base64 48`. Rotating it signs everyone out.

If you prefer, set the secrets in the Cloudflare dashboard instead (Worker, Settings, Variables and secrets), still before merging.

Without all four, the guard (`server/utils/studioGuard.ts`) makes `/_studio` return 503. This is by design: Studio fails closed. The reason is in the Worker log as `[studio-guard] Studio disabled: ...`.

## 4. Switch the build command and merge

Change the dashboard build settings immediately before the merge, not ahead of time. Until the merge, builds of the old `master` would run `pnpm install && pnpm build` on old code.

Cloudflare dashboard, Workers, `digitalseraph-vue`, Settings, Builds.

- Build command: `pnpm install && pnpm build` (was `pnpm install && pnpm generate`)
- Deploy command: `npx wrangler deploy`
- Node version: 24
- Root directory: repo root

Do not set `NUXT_PUBLIC_STUDIO_REPOSITORY_BRANCH` in production. Studio commits to the branch baked in at build time, and it defaults to `master`. Also check that no Git integration CI variables override the Studio repository.

Then merge `feat/admin-studio` into `master`. Workers Builds builds and deploys.

## 5. Checklist after deploy

Public pages and headers:

```bash
curl -sI https://digitalseraph.com/
curl -sI https://digitalseraph.com/nope
curl -sI https://digitalseraph.com/writing/
```

- `/` and `/nope` both show `strict-transport-security`, `x-frame-options: DENY` and `content-security-policy-report-only`.
- `/nope` returns 404 with the site 404 page.
- `/writing/` returns 307 to `/writing` (trailing slash dropped).

Studio:

- [ ] Open `https://digitalseraph.com/_studio` once and sign in with GitHub. The editor loads.
- [ ] A second GitHub account is refused.
- [ ] Edit `content/site.yml` `board.status` and publish. A commit `content: ...` lands on `master` and the rebuild goes live.
- [ ] An invalid theme value fails the build, and the previous deploy stays live.

## Editing notes

- Every Studio publish commits to `master` and triggers a build.
- Saves sort frontmatter keys A-Z and rewrite inline arrays as block lists.
- Commits carry a `Co-authored-by: Nuxt Studio` trailer.
- `description` is not added to files. This is blocked on purpose (`content.build.markdown.contentHeading: false`).
- Drafts in `content/writing/_drafts/` are not shown in Studio. Edit them in the repo.
- Accepted cost: nuxt-studio sets `experimental.checkOutdatedBuildInterval = 30000` for the whole site, so each open visitor tab checks `/_nuxt/builds/latest.json` every 30 s. A possible follow-up is loading Studio's client only on `/_studio`.

## Troubleshooting

### Double sign-in: 429 Too Many Requests

Symptom: sign-in fails with `429 Too Many Requests` on the GitHub callback. The Worker log shows `POST https://github.com/login/oauth/access_token 429`. In the spike, each login sent the callback twice within a second, and after a few tries GitHub refused all logins for a while.

Root cause: not proven. A local trace of the production code path made exactly one OAuth round trip, so the duplicate is outside our config and outside Studio's code. Likely causes:

- Browser speculative loading (Chrome omnibox prefetch or prerender) of `/_studio`. It runs the first redirect and sets a fresh `studio-oauth-state` cookie.
- Two `/_studio` loads close together (reload or double Enter). With one provider, `/_studio` always redirects to `/__nuxt_studio/auth/github`, even when signed in, so every visit is a new OAuth flow and token exchange.
- GitHub rate limits piling up after repeated failed exchanges.

Workaround:

1. Clear site data for `digitalseraph.com`.
2. Wait about a minute for GitHub's rate limit to clear.
3. Open `/_studio` once, from a fresh tab or a link (not typed in the address bar). Do not reload the callback page.

To check what is happening, tail the Worker during sign-in:

```bash
pnpm exec wrangler tail digitalseraph-vue
```

Note each `/__nuxt_studio/auth/github` request's `sec-purpose`, `sec-fetch-*` and `user-agent` headers. `sec-purpose: prefetch` confirms browser prefetching.

Upstream issue searches: https://github.com/nuxt-content/nuxt-studio/issues?q=is%3Aissue+oauth+429 and https://github.com/nuxt-content/nuxt-studio/issues?q=is%3Aissue+login+twice

### `/_studio` returns 503

A secret is missing or invalid. Run `pnpm exec wrangler tail digitalseraph-vue` and read the `[studio-guard] Studio disabled: ...` line. The session secret must be at least 32 characters.

## Rollback

1. Revert the merge commit on `master`. This restores the static build.
2. In the dashboard, set the build command back to `pnpm install && pnpm generate`, with output `.output/public`.

## Cleanup after production works

Spike leftovers. Double check each name before confirming; `wrangler delete` and `wrangler d1 delete` cannot be undone.

```bash
pnpm exec wrangler delete --name digitalseraph-vue-studio-spike
pnpm exec wrangler d1 delete digitalseraph-vue-studio-spike
git push origin --delete studio-spike
git branch -D spike/studio-workers
```

- Delete the spike OAuth app "digitalseraph Studio spike" in GitHub, Settings, Developer settings, OAuth Apps.
- `wrangler.spike.toml` only exists on `spike/studio-workers`, so deleting that branch removes it.

## Later hardening

Not done yet:

- Enforce a real CSP. Studio needs `connect-src https://api.github.com` and avatar images. Check with Studio open.
- Add a Cloudflare WAF rate-limit rule on `/__nuxt_content/*/query` and `/__nuxt_studio/auth/*`.
- Optionally pin your numeric GitHub user id in addition to the email.
- Check that no Cloudflare Git integration CI variables override the Studio repository.

## Verification

Run on 2026-12-27 against the `feat/admin-studio` branch, before merge.

- Typecheck and lint: pass.
- Unit coverage: 66 files, 521 tests pass. Statements 89.15, branches 83.33, functions 90.34, lines 92.08 (thresholds 80, branches 75).
- Build with the dummy Studio env: pass. Route JS is 112838 bytes gzip (budget 122880).
- Post-build tests (`buildOutput`, `noSecretsInBuild`, `studioDocument`): 14 of 14 pass.
- Static e2e: 157 passed, 1 skipped.
- Worker e2e (`worker` project): 19 of 19 pass.
- Public HTML against `master`, for `/`, `/work/01-jump` and `/resume`: no content differences. Remaining differences are build output only: scoped style hashes, build id and payload hash, prerender timestamps, extra module preload and prefetch links for Studio chunks, a `studio` block in the public runtime config, and a `data-content-id` attribute on content pages (`/work/01-jump`).

Left for David: the runbook steps above (OAuth app, D1 database, Worker secrets, build command switch and merge, post-deploy checklist), then the cleanup.
