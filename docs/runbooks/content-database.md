# Content database runbook

Site content lives in the Cloudflare D1 database `digitalseraph-vue-content` (binding `DB`). The `content/` folder is gone. Content is edited in the `/admin` editor ([`admin.md`](./admin.md)); the import script and direct D1 edits also work.

A publish or a delete in the editor purges the cache itself. Purge it by hand after any direct D1 edit, import or restore, or visitors keep seeing the stored pages (see the purge steps under [Backups and restore](#backups-and-restore)).

## Overview

- Tables: `about`, `site` and `resume` hold one row each (id 1). `work` and `writing` hold one row per slug.
- Each row has published columns (what visitors see) and a `draft` JSON column (unpublished edits). A never-published row has only a draft.
- `body_md` is the Markdown and `body_ast` what the page renders from it. `body_ast` is written only by publish and the import, never by hand: the page renders what is stored there, without checking it again. To change a text, publish it.
- `work` and `writing` also have `status`: `draft` or `published`. Drafts are rows with `status = 'draft'`, never files. Reads use published rows only.
- `publish()` (`server/utils/publish.ts`) validates a draft against its zod schema, copies it into the published columns and clears the draft.
- Pages are read through `/api/content/*` (`server/utils/contentRepo.ts`) and rendered by the Worker. Rendered pages are stored in the Cloudflare edge cache, keyed on pathname. A page that rendered with a failed read gets `private, no-store` and is never stored.
- `purgeSiteCache()` clears the zone cache. The editor calls it after every publish and after deleting a published item; the import and direct D1 edits do not. A change to the site theme on already cached pages shows only after a purge.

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

Purge the cache after every restore, or visitors keep seeing the pages stored before it. A restore does not purge, so purge by hand, in one of these ways:

- Admin: the `Clear the cache` button on `/admin`.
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

The admin editor has five more secrets of its own: see [`admin.md`](./admin.md#secrets). The old `NUXT_STUDIO_*` Worker secrets are read by nothing in the repo; delete them when convenient.

## Plan

Workers Paid is required: server rendering needs more than the 10 ms CPU time of the Free plan. The account is already on Workers Paid, so there is no upgrade step.

## Custom domain

The Cache API only works on a custom domain, here `digitalseraph.com`. `wrangler.toml` turns the `workers.dev` address and the preview URLs off: pages would render on every request there, past the cache and the WAF rate limit.

## WAF

The Cloudflare WAF rate-limit rule (Free plan, one rule) covers the public content API and the admin sign-in routes. Its expression and the reason `/api/admin/` is left out are in [`admin.md`](./admin.md#waf). Set it in the dashboard; no code change does it.

Admin responses send `cache-control: private, no-store`, so the edge cache never stores them.

## Optional cleanup

After the deploy is confirmed, the old @nuxt/content `_content_*` tables can be dropped. List them first:

```bash
pnpm exec wrangler d1 execute DB --remote --command "SELECT name FROM sqlite_master"
```

## Troubleshooting

- Stale page after a publish: the editor says so when the purge failed (see [`admin.md`](./admin.md#troubleshooting)). Check `pnpm exec wrangler tail`. The log line `[purgeSiteCache] CLOUDFLARE_ZONE_ID or CLOUDFLARE_PURGE_TOKEN is not set` means a purge secret is missing.
- 500 on every page: the D1 binding or the migrations are missing. Check `[[d1_databases]]` in `wrangler.toml` and run `pnpm db:migrate:remote`.
