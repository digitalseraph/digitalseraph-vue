# Content database runbook

Site content lives in the Cloudflare D1 database `digitalseraph-vue-content` (binding `DB`). The `content/` folder is gone. Content is edited in the `/admin` editor ([`admin.md`](./admin.md)); the import script and direct D1 edits also work.

## Overview

- Tables: `about`, `site` and `resume` hold one row each (id 1). `work` and `writing` hold one row per slug.
- Each row has published columns (what visitors see) and a `draft` JSON column (unpublished edits). A never-published row has only a draft.
- `body_md` is the Markdown and `body_ast` what the page renders from it. `body_ast` is written only by publish and the import, never by hand: the page renders what is stored there, without checking it again. To change a text, publish it.
- `work` and `writing` also have `status`: `draft` or `published`. Drafts are rows with `status = 'draft'`, never files. Reads use published rows only.
- `publish()` (`server/utils/publish.ts`) validates a draft against its zod schema, copies it into the published columns and clears the draft.
- Pages are read through `/api/content/*` (`server/utils/contentRepo.ts`) and rendered by the Worker. Rendered pages are stored in the Cloudflare edge cache, keyed on pathname and content version (see [Cache](#cache)). A page that rendered with a failed read gets `private, no-store` and is never stored.

## Cache

The cache key holds the build and the token in `content_version`. Triggers replace that token on every write to a published column, whoever writes: the editor, the import, a direct D1 edit. The next request then misses every old copy, so there is nothing to purge. Saving a draft changes no token.

- The price is one small D1 read for each page or API request, stored pages included. The database is in the eastern US, so visitors far away wait longer for it.
- When D1 does not answer, a running Worker goes on with the last token it read. One that has just started has none, and cannot serve stored pages until D1 is back.
- A new published column or content table needs its trigger, and so does a table that a migration rebuilds (dropping a table drops its triggers). See `server/db/migrations/0001_content_version.sql` and `tests/server/contentVersion.test.ts`.

## Migrations

Edit `server/db/schema.ts`, then:

```bash
pnpm db:generate         # writes a new SQL file in server/db/migrations
pnpm db:migrate:local    # applies it to the local D1
pnpm db:migrate:remote   # production - ask first
```

Migrate production before the merge: a merge to `master` deploys at once, and the new code expects the new tables.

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

Then give the content a new version. A restore brings back an old token, and a page stored under it can be from another moment:

```bash
pnpm db:migrate:remote   # only after a restore to before migration 0001
pnpm exec wrangler d1 execute DB --remote --command "UPDATE content_version SET token = lower(hex(randomblob(8))) WHERE id = 1"
```

That command also drops every stored page at any other time.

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

- Stale page after a publish: compare `SELECT token FROM content_version` before and after a publish. When it does not change, the triggers are missing.
- 500 on every page: the D1 binding or the migrations are missing. Check `[[d1_databases]]` in `wrangler.toml` and run `pnpm db:migrate:remote`.
