# Content database runbook

Site content lives in the Cloudflare D1 database `digitalseraph-vue-content` (binding `DB`). The `content/` folder is gone. Plan 2 (the `/admin` editor) is not built yet, so until then content changes go through the import script or D1 directly.

Purge the cache after any direct D1 edit or import, or visitors keep seeing the stored pages (see the purge steps under [Backups and restore](#backups-and-restore)).

## Overview

- Tables: `about`, `site` and `resume` hold one row each (id 1). `work` and `writing` hold one row per slug.
- Each row has published columns (what visitors see) and a `draft` JSON column (unpublished edits). A never-published row has only a draft.
- `work` and `writing` also have `status`: `draft` or `published`. Drafts are rows with `status = 'draft'`, never files. Reads use published rows only.
- `publish()` (`server/utils/publish.ts`) validates a draft against its zod schema, copies it into the published columns and clears the draft.
- Pages are read through `/api/content/*` (`server/utils/contentRepo.ts`) and rendered by the Worker. Rendered pages are stored in the Cloudflare edge cache, keyed on pathname. A page that rendered with a failed read gets `private, no-store` and is never stored.
- `purgeSiteCache()` clears the zone cache. Plan 2 calls it after every publish. A change to the site theme on already cached pages shows only after a purge.

## Migrations

Edit `server/db/schema.ts`, then:

```bash
pnpm db:generate         # writes a new SQL file in server/db/migrations
pnpm db:migrate:local    # applies it to the local D1
pnpm db:migrate:remote   # production - ask first
```

## Cutover import

The import reads a content directory (markdown with frontmatter, plus `resume.yml` and `site.yml`) and writes it to D1. Take it from a worktree of `master`, which still has the files:

1. Migrate the remote database first (ask David before running it). The import fails on an unmigrated database:

```bash
pnpm db:migrate:remote
```

2. Import:

```bash
git worktree add ../dsv-content master
pnpm content:import --from ../dsv-content/content --remote --yes
```

Use `--local` to try it against the local D1 first, or `--out <file>` to write the SQL without running it. Make no edits in the old browser editor between the import and the merge, or they are lost.

## Backups and restore

D1 Time Travel keeps point-in-time history:

```bash
pnpm exec wrangler d1 time-travel info digitalseraph-vue-content
pnpm exec wrangler d1 time-travel restore digitalseraph-vue-content --timestamp <ISO>
```

Purge the cache after every restore, or visitors keep seeing the pages stored before it. Nothing calls `purgeSiteCache()` until plan 2, so purge by hand, either way:

- Dashboard: select `digitalseraph.com`, then Caching, Configuration, Purge Everything.
- API: read the values from the shell environment, never paste them into this doc or the shell history (`read -s` keeps them out of both):

```bash
read CLOUDFLARE_ZONE_ID
read -s CLOUDFLARE_PURGE_TOKEN
curl -X POST "https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID/purge_cache" \
  -H "Authorization: Bearer $CLOUDFLARE_PURGE_TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"purge_everything":true}'
```

## Secrets

Set with `pnpm exec wrangler secret put <NAME>`; never commit values (`.env.example` lists the names).

- `CLOUDFLARE_ZONE_ID` - the zone id of `digitalseraph.com`.
- `CLOUDFLARE_PURGE_TOKEN` - an API token scoped to that zone with Cache Purge only.

The old `NUXT_STUDIO_*` Worker secrets stay in place until plan 2 replaces them.

## Plan

Workers Paid is required: server rendering needs more than the 10 ms CPU time of the Free plan. The account is already on Workers Paid, so there is no upgrade step.

## Custom domain

The Cache API only works on a custom domain, here `digitalseraph.com`. On `workers.dev` pages render on every request and are never cached.

## WAF

The Cloudflare WAF rate-limit rule (Free plan, one rule) still matches `(starts_with(http.request.uri.path, "/__nuxt_content/") and ends_with(http.request.uri.path, "/query")) or starts_with(http.request.uri.path, "/__nuxt_studio/auth/")`, at 20 requests per 10 s per IP, block for 10 s. Neither path exists any more.

Repoint it to `/api/content/` now, and to the admin sign-in path in plan 2. Do this in the dashboard; no code change does it.

## Plan 2 note

Admin responses must send `cache-control: private, no-store`, so the edge cache never stores them.

## Optional cleanup

After the deploy is confirmed, the old @nuxt/content `_content_*` tables can be dropped. List them first:

```bash
pnpm exec wrangler d1 execute DB --remote --command "SELECT name FROM sqlite_master"
```

## Troubleshooting

- Stale page after a publish (once plan 2's publish exists, which is the first caller of the purge): check `pnpm exec wrangler tail`. The log line `[purgeSiteCache] CLOUDFLARE_ZONE_ID or CLOUDFLARE_PURGE_TOKEN is not set` means a purge secret is missing.
- 500 on every page: the D1 binding or the migrations are missing. Check `[[d1_databases]]` in `wrangler.toml` and run `pnpm db:migrate:remote`.
