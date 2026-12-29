# Admin runbook

The `/admin` editor: what it does, how to set it up, how to go live, and what to check when it misbehaves. Database, migrations, backups and the cache purge steps are in [`content-database.md`](./content-database.md).

## Overview

- `/admin` lists the Work projects and Writing posts and has pages for About, Resume and Site. The editor creates, edits, publishes and deletes content in D1. Images go to R2.
- The admin is drawn in the browser only. The server decides who gets in: every request to `/admin` and `/api/admin` goes through `server/middleware/20.admin-guard.ts`. Admin responses send `cache-control: private, no-store`, `x-robots-tag: noindex, nofollow` and `cross-origin-opener-policy: same-origin`, and the edge cache never stores them.
- Sign-in is GitHub OAuth. An account may sign in only when **both** hold: its numeric GitHub user id equals `ADMIN_GITHUB_USER_ID`, and at least one of its **verified** GitHub emails is listed in `ADMIN_GITHUB_MODERATORS` (compared in lowercase). Anyone else gets `403 This account may not sign in.`
- The session is a sealed cookie (`__Host-ds_admin`, HttpOnly, Secure, SameSite=Lax) valid for 7 days. There is no server-side session list, so see [Sessions](#sessions) for what ends one.
- Fail closed: if any of the five secrets is missing or invalid, every admin path answers `503`, sign-in included. Nothing is open by default.

### What the editor does

- **Autosave.** An edit is saved 800 ms after the last keystroke. The status line reads `Saved`, `Unsaved changes`, `Save failed` or `Changed elsewhere - reload`. Ctrl+S (Cmd+S on a Mac) saves at once. A failed save is tried again by the next edit or by Ctrl+S, and also when you press Publish or leave the page.
- **Publish.** Saves first, then asks the server to validate the draft against the content schema, render the Markdown, and move the draft into the published columns in one update. A draft that is not the one this page saved last (or loaded, if it has not saved yet) is refused (conflict). On success the server purges the whole zone cache. Publish is held, with the reason shown, while a field is invalid, an image is uploading, an image placeholder is unfinished, the page shows `Changed elsewhere - reload`, or there is nothing to publish.
- **Discard draft.** Only for an item that is already published and has a draft. Drops the draft, keeps the published version, purges nothing.
- **Delete.** Only for Work and Writing items. You type the slug to confirm. It removes the row, the draft and the published version together. It purges the cache only when the item had been published.

### Cache warning

Publish and delete purge the cache themselves. When the purge did not happen, the editor shows a warning with a `Clear the cache again` button. After a publish it reads:

> Published, but the cache was not cleared: visitors may see the old page until the next purge (see the admin runbook).

After a delete it starts with `Deleted, but`. After a publish that got no answer it starts with `The item may be published and the cache not cleared`, because nobody knows whether it worked.

The warning lives in the page's memory: a full page load forgets it. The `Clear the cache` button at the bottom of `/admin` is there at any time (only while a warning shows its own button, that one takes its place). Use it when visitors still see an old page, or after a change made directly in the database. It says as text whether it worked. If it does not, purge by hand (see [Backups and restore](./content-database.md#backups-and-restore)). Pages stay in the edge cache for a year unless purged, so a missed purge does not fix itself.

### Things that surprise

- **Delete cannot be undone in the admin.** The way back is D1 Time Travel: see [Backups and restore](./content-database.md#backups-and-restore). Images in R2 are not touched.
- **An old tab can delete an item that another tab has changed.** Delete does not compare versions.
- **Time limits.** A request that has not finished after 30 s counts as "no answer", an upload after 5 minutes. A save whose answer was lost is checked against the server on the next save, so it is not reported as a conflict with yourself.
- **Leaving while a publish runs** asks for confirmation. After a yes, its outcome is not shown: open the item again to see whether it went through.
- **Other open admin tabs** keep showing what they loaded until their next request.

## GitHub OAuth app

You need two OAuth apps, one for production and one for local runs, so that a dev secret never touches production. Create them under the GitHub account's Settings, Developer settings, OAuth Apps.

| App | Authorization callback URL |
| --- | --- |
| Production | `https://digitalseraph.com/admin/auth/callback` |
| Local | `http://127.0.0.1:3000/admin/auth/callback` |

The callback is built from the origin the browser used (`server/utils/githubOAuth.ts`, `callbackUrl`), and GitHub requires it to match the app's registered URL. So open the local admin at `http://127.0.0.1:3000`, not `localhost`, and sign in on `https://digitalseraph.com`, not on `www.`. The Worker does not answer on `workers.dev`: `wrangler.toml` turns that address and the preview URLs off, because the WAF rate limit and the edge cache only work on the site's own domains.

The app asks GitHub for the `user:email` scope and sets `allow_signup=false`. Keep the **client secret** out of the repo: it goes in as a secret (next section).

Find the numeric user id of the account that may sign in:

```bash
gh api user --jq .id
```

Check which emails are verified (the one you list in `ADMIN_GITHUB_MODERATORS` must be verified):

```bash
gh api user/emails --jq '.[] | select(.verified) | .email'
```

If `gh` is not allowed to read emails, run `gh auth refresh -s user:email` first.

## Secrets

The names are in `.env.example`; values are never committed. Five are the admin's. Two more already exist from the purge setup.

| Secret | Value |
| --- | --- |
| `ADMIN_GITHUB_CLIENT_ID` | Client id of the production OAuth app |
| `ADMIN_GITHUB_CLIENT_SECRET` | Client secret of the same app |
| `ADMIN_GITHUB_USER_ID` | The numeric id from above. Digits only |
| `ADMIN_GITHUB_MODERATORS` | Comma-separated emails, at least one |
| `ADMIN_SESSION_SECRET` | At least 32 characters, random. Spaces around it do not count |
| `CLOUDFLARE_ZONE_ID`, `CLOUDFLARE_PURGE_TOKEN` | For the cache purge (see `content-database.md`, Secrets). The token needs Cache Purge on that zone only |

Set each one with a prompt, so the value never lands in the shell history or the process list:

```bash
pnpm exec wrangler secret put ADMIN_GITHUB_CLIENT_ID
```

Repeat for the other four. Make the session secret with:

```bash
openssl rand -base64 48
```

Copy its output into the `ADMIN_SESSION_SECRET` prompt. Confirm that all of them exist (names only are listed):

```bash
pnpm exec wrangler secret list
```

### Sessions

- **Rotating `ADMIN_SESSION_SECRET` ends every session** (the cookies can no longer be opened). It also invalidates a sign-in that is in progress.
- **Changing `ADMIN_GITHUB_USER_ID` ends the sessions** of the old account: the guard compares the session's user id with the configured one on every request.
- **Changing `ADMIN_GITHUB_MODERATORS` does not end a session.** The email list is checked at sign-in only. To lock someone out at once, rotate the session secret.
- **Sign out clears the cookie in that browser only.** A copy of the cookie stays valid until it expires, at most 7 days, or until the session secret is rotated.

### Local runs

Both `pnpm dev` and `wrangler dev` read `.dev.vars` (gitignored) in the repo root. Copy the five `ADMIN_*` names from `.env.example` into it with the **local** OAuth app's values and a different session secret. Then:

```bash
pnpm dev --host 127.0.0.1
```

Open `http://127.0.0.1:3000/admin`. The address must be `127.0.0.1` so that it matches the callback. With a missing or invalid value the admin answers 503 and logs the same `[admin] disabled:` line as the Worker. To run the built Worker instead, run `pnpm build`, then `pnpm e2e:serve`. Each start puts the seeded items (About, Resume, Site and the seed's projects and posts) back to the seed, so edits and drafts of those are lost, and a deleted one returns. Items that you created stay. To start from nothing, delete `.wrangler/e2e` first. The README has the short version.

## Images

- Paste or drop an image into the Markdown editor. A placeholder holds its place until the upload ends.
- Types: PNG, JPEG, GIF, WebP, AVIF. SVG is refused on purpose, since served from this origin it can run script. The server decides the type from the file's first bytes, never from what the browser claims (`415` otherwise).
- Size: up to 10 MiB (10,485,760 bytes) (`413` otherwise). A JPEG is checked after it has been scaled and re-encoded.
- Storage: the R2 bucket `digitalseraph-vue-media`, binding `MEDIA`. The key is the first 16 bytes of the SHA-256 of the file in hex plus the extension, so the same file always has the same address, `/media/<key>`. Images are served with `cache-control: public, max-age=31536000, immutable`.
- **An uploaded image is public** to anyone who has its address, a draft's image included.
- **Nothing is ever deleted from the bucket**, not when you remove an image from a post, and not when you delete the post. Unused files stay until someone removes them by hand.

### Hidden data

Uploads are public, so the editor removes hidden data (place, camera, comments) in the browser before it sends the file. **The server does not do this**: it only checks type and size, so a file sent straight to the API is stored as it is. As built:

| Type | What happens |
| --- | --- |
| JPEG | Drawn again on a canvas and saved as a new JPEG at quality 0.9, turned upright, and scaled down when its longest edge is over 2400 pixels. Only the picture remains, and it is re-encoded. |
| PNG | Only the pixels, transparency, animation frames and colour information stay. Exif, text, times, print size and unknown chunks are removed, and so are bytes after the end of the picture. Exif that holds a rotation is refused, since the picture would turn. |
| WebP | Only the picture, transparency, animation frames and the colour profile stay. Exif, XMP and every other chunk are removed, and so are bytes after the end of the picture. Exif that holds a rotation is refused, since the picture would turn. |
| GIF | Not cleaned, checked: refused when it holds anything but frames, colours and the loop. A comment with text is refused, and so is data after the end. A blank comment passes. |
| AVIF | Not cleaned, checked: refused when it holds user data, XML, Exif or XMP, or non-blank filler. |

PNG, WebP, GIF and AVIF keep their size in pixels: scale a large one down before you add it. Every visitor of the post loads what you upload.

What this does not cover:

- A colour profile stays whole, so a profile you named yourself keeps its name.
- Compressed picture data is not inspected.
- The creation time of an animated AVIF stays.

A refused file is not uploaded, and the editor says why and how to fix it (save a copy without metadata in an image editor).

## WAF

The Cloudflare WAF has one rate-limit rule on the Free plan: 20 requests per 10 s per IP, block for 10 s. Set its expression to:

```text
starts_with(http.request.uri.path, "/api/content/") or starts_with(http.request.uri.path, "/admin/auth/")
```

This covers the public content API and the sign-in routes, which anyone on the internet can reach. Do it in the dashboard, Security, WAF, Rate limiting rules; no code change does it. Open the rule first and compare: it may already match `/api/content/`.

The rule compares the path as it arrives, so it relies on the zone setting "Normalize incoming URLs" (Rules, Settings). It was on when checked on 2026-12-29. With it off, a percent-encoded spelling of a path would get past the limit.

`/api/admin/` is left out on purpose. It needs a signed-in session and a CSRF token anyway, and the editor calls it often (an autosave after every pause in typing, previews, uploads). A limit of 20 per 10 s is a limit on the author. (That reasoning is design intent, not something the code enforces.)

## Going live

In this order. Steps 1 to 4 prepare the deploy and change nothing that visitors see, so there can be time between them. Step 5, the deploy, puts the admin live.

1. **Create the R2 bucket** `digitalseraph-vue-media`, in the dashboard (R2 Object Storage) or with:

   ```bash
   pnpm exec wrangler r2 bucket create digitalseraph-vue-media
   ```

   Do it before the deploy: `wrangler.toml` always declares the binding, so without the bucket the deploy most likely fails and the site stays on the old build. (Expected, not tried.)
2. **Create the production OAuth app** and note its client id and secret ([GitHub OAuth app](#github-oauth-app)).
3. **Set the five secrets**, and check that the two purge secrets exist ([Secrets](#secrets)). Until all five are valid, `/admin` answers 503.
4. **Update the WAF rule** ([WAF](#waf)), before or with the deploy.
5. **Deploy** (merge to `master`; the Git integration builds and deploys, see the README).
6. **Wait about a minute.** Old `/_nuxt` files answer 404 as soon as a new build is live, so a page that was open before the deploy can fail to load its scripts until reloaded.
7. **Check.**
   - `https://digitalseraph.com/admin` redirects to GitHub sign-in (not 503, not the editor).
   - Signing in with the right account lands on `/admin`; with another account you see `This account may not sign in.`
   - Edit a draft, see `Saved`, publish it, and see the change on the public page without a cache warning.
   - Paste a small image: it appears as `/media/<key>` and loads.
   - Sign out lands on the public site.
   - The Worker's `workers.dev` address (`digitalseraph-vue.<account subdomain>.workers.dev`) no longer answers with the site.

## Rolling back

What the build before the admin (commit `342ebf5`) does with what has happened since:

- **Published content stays readable.** The admin came without a database migration, and the stored `body_ast` has the same shape. The schemas only got stricter.
- **Drafts stay in the database**, unseen.
- **Uploaded images are broken** until you roll forward, because that build has no `/media` route. The files stay in R2.
- **The secrets do no harm.** That build does not read the `ADMIN_*` ones.

Two ways back:

- **Revert the merge on `master`.** The Git integration deploys it. Keep `workers_dev = false` and `preview_urls = false` in `wrangler.toml`: without `workers_dev`, the deploy turns the `workers.dev` address on again.
- **`pnpm exec wrangler rollback <version-id>`** is faster. Take the id from `pnpm exec wrangler deployments list`; without one it takes the latest stable version before the current one. It changes the code that runs, not D1 or R2, and it leaves `workers.dev` off. When secrets have changed since that version was deployed, it lists them and asks before it goes on. The next push to `master` deploys `master` again, so revert there too.

Then purge the cache by hand ([Backups and restore](./content-database.md#backups-and-restore)), since the old build has no button for it. The edge cache is kept per build, so the old build can find pages that it stored earlier.

After you roll forward, check with `pnpm exec wrangler secret list` that all seven secrets are there, and purge once more.

## Troubleshooting

Logs: `pnpm exec wrangler tail` (leave it running, then repeat the action).

| Symptom | Cause and fix |
| --- | --- |
| `/admin` or `/api/admin/*` answers 503 | A secret is missing or invalid. `wrangler tail` shows `[admin] disabled: <what>`: client id and secret both set, `ADMIN_GITHUB_USER_ID` digits only, at least one moderator email, session secret of at least 32 characters. The message names the field, never the value. |
| 403 `This account may not sign in.` at sign-in | The GitHub account's id is not `ADMIN_GITHUB_USER_ID`, or none of its verified emails is in `ADMIN_GITHUB_MODERATORS`. The log shows `[admin-auth] refused GitHub user <id> (<login>)`. Check `gh api user --jq .id` and the verified emails. |
| 502 `GitHub sign-in failed.` | GitHub refused the code or could not be reached. The log names the request. `[admin-auth] token exchange failed: <reason>`: check the client secret and that the app's callback URL matches the address in the browser exactly. `[admin-auth] GET /user failed: <status>` or `[admin-auth] GET /user/emails failed: <status>`: the sign-in itself worked, but GitHub did not give the account's data. For the emails, check that the app still has the `user:email` permission: revoke it under the GitHub account's Settings, Applications, and sign in again. With `timed out` (10 s per request) or `network error` as the reason, GitHub did not answer: try again later. |
| 400 `Sign-in expired, start again.` | The one-time sign-in cookie was missing, used already or older than 10 minutes (a reload of the callback does this), the answer did not belong to the newest sign-in (a second tab does this), or you cancelled at GitHub. Start again from `/admin`. |
| The editor goes to GitHub sign-in by itself, or shows `Your session has ended` | The session expired (7 days), or the session secret or user id changed. With unsaved text the browser first asks whether to leave, and only that question protects the text: stay, copy the text, then sign in again. |
| Publish shows the cache warning | A purge secret is missing, or the Cloudflare API refused or did not answer. `wrangler tail` shows `[purgeSiteCache] CLOUDFLARE_ZONE_ID or CLOUDFLARE_PURGE_TOKEN is not set`, `[purgeSiteCache] Cloudflare API returned <status>` or `[purgeSiteCache] request failed: <message>`. A local run without the two purge secrets warns on every publish. Fix the secret, press `Clear the cache again` (or `Clear the cache` on `/admin`), or purge by hand ([Backups and restore](./content-database.md#backups-and-restore)). |
| `Changed elsewhere - reload` | The item was saved or published from another tab or device. Copy what you need from this page, then reload it. Saving stops until you do. |
| `Save failed` | No answer, or the server refused the save. The message under the status says which. The text is still on the page; Ctrl+S tries again. |
| An image is refused | The message names the reason. See [Hidden data](#hidden-data). |
