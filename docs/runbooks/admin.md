# Admin runbook

The `/admin` editor: what it does, how to set it up, how to go live, and what to check when it misbehaves. Database, migrations, backups and the cache purge steps are in [`content-database.md`](./content-database.md).

## Overview

- `/admin` lists the Work projects and Writing posts and has pages for About, Resume and Site. The editor creates, edits, publishes and deletes content in D1. Images go to R2.
- The admin is drawn in the browser only. The server decides who gets in: every request to `/admin` and `/api/admin` goes through `server/middleware/20.admin-guard.ts`. Admin responses send `cache-control: private, no-store` and `x-robots-tag: noindex, nofollow`, and the edge cache never stores them.
- Sign-in is GitHub OAuth. An account may sign in only when **both** hold: its numeric GitHub user id equals `ADMIN_GITHUB_USER_ID`, and at least one of its **verified** GitHub emails is listed in `ADMIN_GITHUB_MODERATORS` (compared in lowercase). Anyone else gets `403 This account may not sign in.`
- The session is a sealed cookie (`__Host-ds_admin`, HttpOnly, Secure, SameSite=Lax) valid for 7 days. There is no server-side session list, so see [Sessions](#sessions) for what ends one.
- Fail closed: if any of the five secrets is missing or invalid, every admin path answers `503`, sign-in included. Nothing is open by default.

### What the editor does

- **Autosave.** An edit is saved 800 ms after the last keystroke. The status line reads `Saved`, `Unsaved changes`, `Save failed` or `Changed elsewhere - reload`. Ctrl+S (Cmd+S on a Mac) saves at once. A failed save is tried again by the next edit or by Ctrl+S, and also when you press Publish or leave the page.
- **Publish.** Saves first, then asks the server to validate the draft against the content schema, render the Markdown, and move the draft into the published columns in one update. A draft that changed since the editor loaded it is refused (conflict). On success the server purges the whole zone cache. Publish is held, with the reason shown, while a field is invalid, an image is uploading, an image placeholder is unfinished, the page shows `Changed elsewhere - reload`, or there is nothing to publish.
- **Discard draft.** Only for an item that is already published and has a draft. Drops the draft, keeps the published version, purges nothing.
- **Delete.** Only for Work and Writing items. You type the slug to confirm. It removes the row, the draft and the published version together. It purges the cache only when the item had been published.

### Cache warning

Publish and delete purge the cache themselves. When the purge did not happen, the editor shows `Published, but the cache was not cleared: visitors may see the old page until the next purge` (`Deleted, but ...` after a delete) and a `Clear the cache again` button that retries. The warning lives in the page's memory: a full page load forgets it, so retry before you reload. If it will not clear, purge by hand (see [Troubleshooting](#troubleshooting)). Pages stay in the edge cache for a year unless purged, so a missed purge does not fix itself.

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

The callback is built from the origin the browser used (`server/utils/githubOAuth.ts`, `callbackUrl`), and GitHub requires it to match the app's registered URL. So open the local admin at `http://127.0.0.1:3000`, not `localhost`, and sign in on `https://digitalseraph.com`, not on `www.` or `workers.dev`, unless you register those too.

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
| `ADMIN_SESSION_SECRET` | At least 32 characters, random |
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

Open `http://127.0.0.1:3000/admin`. The address must be `127.0.0.1` so that it matches the callback. With a missing or invalid value the admin answers 503 and logs the same `[admin] disabled:` line as the Worker. To run the built Worker instead, run `pnpm build`, then `pnpm e2e:serve` (it re-seeds its local database on every start). The README has the short version.

## Images

- Paste or drop an image into the Markdown editor. A placeholder holds its place until the upload ends.
- Types: PNG, JPEG, GIF, WebP, AVIF. SVG is refused on purpose, since served from this origin it can run script. The server decides the type from the file's first bytes, never from what the browser claims (`415` otherwise).
- Size: up to 10 MiB (10,485,760 bytes) (`413` otherwise). A JPEG is checked after it has been re-encoded.
- Storage: the R2 bucket `digitalseraph-vue-media`, binding `MEDIA`. The key is the first 16 bytes of the SHA-256 of the file in hex plus the extension, so the same file always has the same address, `/media/<key>`. Images are served with `cache-control: public, max-age=31536000, immutable`.
- **An uploaded image is public** to anyone who has its address, a draft's image included.
- **Nothing is ever deleted from the bucket**, not when you remove an image from a post, and not when you delete the post. Unused files stay until someone removes them by hand.

### Hidden data

Uploads are public, so the editor removes hidden data (place, camera, comments) in the browser before it sends the file. **The server does not do this**: it only checks type and size, so a file sent straight to the API is stored as it is. As built:

| Type | What happens |
| --- | --- |
| JPEG | Drawn again on a canvas and saved as a new JPEG at quality 0.9, turned upright. Only the picture remains, and it is re-encoded. |
| PNG | Only the pixels, transparency, animation frames and colour information stay. Exif, text, times, print size and unknown chunks are removed, and so are bytes after the end of the picture. Exif that holds a rotation is refused, since the picture would turn. |
| WebP | Exif and XMP are removed. Colour profile, transparency and animation stay. |
| GIF | Not cleaned, checked: refused when it holds anything but frames, colours and the loop. A GIF with a comment is refused, and so is data after the end. |
| AVIF | Not cleaned, checked: refused when it holds user data, XML, Exif or XMP, or non-blank filler. |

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

`/api/admin/` is left out on purpose. It needs a signed-in session and a CSRF token anyway, and the editor calls it often (an autosave after every pause in typing, previews, uploads). A limit of 20 per 10 s is a limit on the author. (That reasoning is design intent, not something the code enforces.)

## Going live

In this order. Each step is safe to do before the next; the last one is not.

1. **Create the R2 bucket** `digitalseraph-vue-media` before the deploy, since the Worker binds it. Without the binding, uploads and `/media/<key>` answer `500` with `R2 binding MEDIA is missing`.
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

## Troubleshooting

Logs: `pnpm exec wrangler tail` (leave it running, then repeat the action).

| Symptom | Cause and fix |
| --- | --- |
| `/admin` or `/api/admin/*` answers 503 | A secret is missing or invalid. `wrangler tail` shows `[admin] disabled: <what>`: client id and secret both set, `ADMIN_GITHUB_USER_ID` digits only, at least one moderator email, session secret of at least 32 characters. The message names the field, never the value. |
| 403 `This account may not sign in.` at sign-in | The GitHub account's id is not `ADMIN_GITHUB_USER_ID`, or none of its verified emails is in `ADMIN_GITHUB_MODERATORS`. The log shows `[admin-auth] refused GitHub user <id> (<login>)`. Check `gh api user --jq .id` and the verified emails. |
| 502 `GitHub sign-in failed.` | GitHub refused the code or could not be reached. The log shows `[admin-auth] token exchange failed: <reason>`. Check the client secret and that the app's callback URL matches the address in the browser exactly. |
| 400 `Sign-in expired, start again.` | The one-time sign-in cookie was missing, used already or older than 10 minutes. A reload of the callback, or a second tab, does this. Start again from `/admin`. |
| The editor shows `Your session has ended` | The session expired (7 days), or the session secret or user id changed. Copy your text, sign in again. |
| Publish shows the cache warning | A purge secret is missing or the Cloudflare API refused. `wrangler tail` shows `[purgeSiteCache] CLOUDFLARE_ZONE_ID or CLOUDFLARE_PURGE_TOKEN is not set`, or `Cloudflare API returned <status>`. Fix the secret, press `Clear the cache again`, or purge by hand ([Backups and restore](./content-database.md#backups-and-restore)). |
| `Changed elsewhere - reload` | The item was saved or published from another tab or device. Copy what you need from this page, then reload it. Saving stops until you do. |
| `Save failed` | No answer, or the server refused the save. The message under the status says which. The text is still on the page; Ctrl+S tries again. |
| An image is refused | The message names the reason. See [Hidden data](#hidden-data). |
