# Custom admin with database content - design

Status: draft, for David's approval (2026-12-28). Supersedes the Nuxt Studio admin (`2026-12-27-studio-spike-findings.md`, plan `2026-12-27-admin-studio.md`).

## Intent and why

David replaces Nuxt Studio with an admin built in this codebase. Two reasons, in his words:

- "i dont like the editor, it sucks ass."
- "i dont like the waiting and having to push a commit then waiting for deploy to update something"

He also decided: "i dont want the content as files in the repo. that should be in a database", and picked CodeMirror for the editor.

So: content lives in a database, edits go live as soon as they are published, and the editor is ours.

## Goals

- All site content is stored in Cloudflare D1, not in `content/`.
- `/admin` lets David edit every content type and publish; a published change is live on the next request (seconds, no build, no deploy).
- Prose is written in Markdown with CodeMirror 6, beside a live preview rendered by the site's own renderer in a chosen theme.
- Structured content (résumé, work details, site settings) is edited in forms generated from the schema.
- Images are uploaded to R2 from the editor.
- Visitors keep fast pages: rendered pages are cached at the edge and refreshed on publish.
- All three themes keep working unchanged in look; their views keep receiving the same data shapes.

## Non-goals

- Multiple editors, roles or comments. David is the only user.
- Content history or versioning beyond D1 Time Travel.
- Scheduled publishing.
- A WYSIWYG editor.
- Keeping content in git (explicitly rejected by David).

## Anti-goals (failure even if it works)

- An editor that rewrites what David typed (key sorting, reformatting): the Studio complaint.
- Any wait after Publish longer than a page load.
- Slower pages for visitors than today's prerendered site.
- Leftover drafts silently reaching the live site (the "DAVID MILLERS" incident).
- Admin routes, API or session reachable without David's GitHub sign-in.

## Constraints

- Hosting: one Cloudflare Worker (`digitalseraph-vue`, Nitro `cloudflare_module`), D1 binding `DB` (`digitalseraph-vue-content`, already created), static assets binding.
- Workers CPU: Workers Paid (30 s CPU per request); the Free plan's 10 ms is too little for server rendering.
- Security (carried from the Studio work): fail closed when auth config is missing (today's `server/utils/studioGuard.ts` behaviour), GitHub sign-in limited to David, session secret >= 32 chars, `no-store` and `noindex` on admin and API responses, safe redirect allowlist, WAF rate limit on the sign-in and API paths (one rule on the Free plan; today it covers `/__nuxt_studio/auth/*` and `/__nuxt_content/*/query`).
- Repo rules (CLAUDE.md): pages load data once and render only `<ThemedView>`; colours and type only through tokens; motion respects `prefers-reduced-motion`; shared logic in composables.
- Existing tests: 541 unit, 164 static e2e, 19 Worker e2e, all green; the plan migrates them.

## Approaches

Where content lives (decided by David: database):

1. **D1 as the source of truth, Worker renders pages (picked).** Instant publish; no files in the repo.
2. Git as the source of truth with a live D1 layer: rejected, two copies to keep in step.
3. Keep git and the build, faster deploy: rejected, still a wait.

Prose editor (decided by David: CodeMirror):

1. **CodeMirror 6, Markdown source with live preview (picked).** Lossless; what is saved is what renders.
2. Tiptap WYSIWYG: rejected, Markdown round-trips rewrite the source.
3. Milkdown: rejected, smaller ecosystem, harder to style.

## Design

### Data

- Drizzle ORM over D1, with migrations in the repo (`server/db/schema.ts`, `server/db/migrations/`).
- One table per content type, mirroring today's zod schemas in `content.config.ts` (about, work, writing, site, resume). Lists and nested objects (résumé experience, stack, links) are JSON columns validated by the same zod schemas, moved to `shared/schemas/`.
- Every row has a published version and a draft version (`draft_json`, `draft_updated_at`). Publish copies draft to published in one statement. The site only ever reads published columns. Discard drops the draft.
- Writing posts: `status` is `draft` (never published) or `published`. A never-published post is invisible to the site, the sitemap and the feed.
- Markdown bodies are stored as source text, plus the parsed MDC AST of the published version (computed at publish, so visitor requests never parse Markdown).
- Import: a one-time script reads today's `content/` files into D1 (local and remote), then `content/` is deleted.

### Serving

- Pages are server-rendered by the Worker from D1 published data. Prerendering stops for content pages.
- Rendered HTML is cached at the edge with the Cloudflare Cache API, keyed by URL. Publish purges the zone cache through the Cloudflare purge API (an API token, stored as a Worker secret), so no request reads D1 just to check freshness. After a publish each page misses once and re-renders. A cache hit still invokes the Worker but is served from the edge, close to today's static assets.
- Production is served from the custom domain `digitalseraph.com` (the Cache API is a no-op on `workers.dev`).
- The site default theme moves from build time (`nuxt.config.ts` reads `content/site.yml`) to runtime (read from D1 with the rest of the site settings).
- Static assets (`/_nuxt/*`, fonts, images in `public/`) stay as they are.
- `feed.xml` and `sitemap.xml` read D1 the same way.
- The theme system is untouched: pages still pass data to `<ThemedView>`; composables (`useResume`, `useContentIndex`, `useBoard`, `useHomeContent`) switch from `queryCollection` to `$fetch` of a small read API (`/api/content/...`), with the same return shapes.
- Prose renders with `@nuxtjs/mdc` (`MDCRenderer` from the stored AST), keeping today's prose components and the Shiki theme in `app/assets/shiki/`.

### Admin

- `/admin` is a Nuxt route, client-rendered, outside the theme system, with its own small design (frontend-design and taste-skill rules apply).
- Sign-in: GitHub OAuth, allowed only for David's GitHub account. Session in an encrypted, http-only cookie. All `/admin` and `/api/admin/*` requests check the session; missing auth config returns 503 (fail closed).
- Screens: a list per content type; an editor per item; site settings.
- Prose editor: CodeMirror 6 (Markdown mode, the site's dark and light tokens, keyboard shortcuts for bold, italic, link, code, headings; search), preview pane beside it rendering the draft with `@nuxtjs/mdc` inside the chosen theme. Preview updates as David types (debounced).
- Structured editor: forms generated from the zod schemas: text, number, date, boolean, select (theme), string lists, and lists of objects with add, remove and drag to reorder. Errors show under each field.
- Autosave: the draft saves to D1 a moment after typing stops; the screen shows "Saved" / "Unsaved changes" / "Save failed" plainly.
- Publish: one button per item; disabled while the draft is invalid; on success the live page shows the change on its next load.
- Images: paste or drop into the editor uploads to an R2 bucket and inserts the Markdown image. Served from a Worker route with long cache headers.

### Removed

- Nuxt Studio, @nuxt/content, the Studio guard routes (`/_studio`, `/__nuxt_studio/*`), the `content/` folder, Studio's runtime config, the `run_worker_first` Studio paths, the Studio runbook (replaced by an admin runbook), the `NUXT_STUDIO_*` secrets (replaced by admin secrets).

## Decided by David (2026-12-28)

1. **Workers Paid: yes.** Server-rendering needs more than the Free plan's 10 ms CPU per request; Workers Paid ($5/month, 30 s CPU) is used. David upgrades the plan in the dashboard (billing).
2. **R2 for images: yes.** One bucket, created when the plan reaches that step.

## Calls made by the designer (David can override)

- Drizzle ORM for D1 (typed queries and migrations).
- Draft and published versions per row; publish is explicit, autosave only touches the draft.
- Edge cache purged on publish (purge API), not keyed by a version read from D1 on every request: D1 has one primary region, and a per-request read would add latency far from it.
- A Worker-rendered, edge-cached page counts as "not slower" than today's static page.
- Plan phases: the serving layer (D1 reads, SSR, cache) is its own phase before the admin.
- GitHub OAuth sign-in kept (already set up and rate-limited).
- D1 Time Travel as the only backup (no git snapshots, per David).

## Left to the builder

- Table and column names, the exact read API routes, cache key format.
- CodeMirror extensions beyond those named.
- Admin layout and styling within the site's tokens.
- Test strategy per part (unit for schemas, publish and cache versioning; e2e for sign-in, editing, publish-is-live).
