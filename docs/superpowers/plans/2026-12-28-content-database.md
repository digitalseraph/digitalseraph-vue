# Content database (plan 1 of 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The site reads all content from Cloudflare D1 and is server-rendered by the Worker behind an edge cache, with Nuxt Studio, @nuxt/content and `content/` gone and every theme looking as it does today.

**Architecture:** Drizzle tables per content type hold published columns plus a draft JSON column; a `publish()` util copies a validated draft into the published columns with a Markdown AST computed once. Pages load data through a small public read API (`/api/content/*`) that the existing composables call with `$fetch`, keeping their return shapes. Rendered HTML and API JSON are stored in the Cloudflare Cache API keyed by URL plus build id; `purgeSiteCache()` empties it through the Cloudflare purge API (called by plan 2's publish endpoint).

**Tech Stack:** Nuxt 4.7 / Nitro 2.14 (`cloudflare_module`, h3 v1), Vue 3, Pinia, Cloudflare D1, drizzle-orm 0.45 (`drizzle-orm/d1`), drizzle-kit 0.31, zod 4.6, @nuxtjs/mdc 0.23 + minimark + shiki 4 (JS regex engine), Miniflare (server tests), Vitest 4 + @nuxt/test-utils, Playwright against `wrangler dev`.

**Spec:** `docs/superpowers/specs/2026-12-28-custom-admin-design.md` (sections Data, Serving, Removed). Plan 2 (the `/admin` UI, sign-in, CodeMirror, R2) is out of scope.

## Global Constraints

- Work only on branch `feat/custom-admin`. Never push, merge or write to remote D1 / Worker secrets without David's explicit yes for that step (Task 12 lists them). master auto-deploys on push.
- Pages load data once and render only `<ThemedView name="…" />` (`tests/unit/themeBoundaries.test.ts`). Views receive the same data shapes as today (fields, `id`, `stem`, minimark `body`).
- `app/app.vue` keeps holding `useContentIndex()` and `useResume()` (and from Task 10, `useSiteSettings()`), because a theme swap remounts layout and page and Nuxt drops async data no mounted component uses.
- Unpublished writing (status `draft`) never appears on any page, the sitemap, the feed, or any `/api/content/*` response.
- Stored Markdown AST is minimark (`{ type: "minimark", value, toc }`), the format @nuxt/content stores today, so `extractHeadings`, reading time and `ContentRenderer`-equivalent output stay byte-for-byte the same.
- Shiki theme stays `app/assets/shiki/digitalseraph-dark.json`; langs `ts, js, vue, bash, shell, css, html, json, yaml, md, diff`. Highlighting uses the JavaScript regex engine (no WASM on Workers).
- D1 binding `DB`, database `digitalseraph-vue-content`. New tables must not use the `_content_` prefix (@nuxt/content's tables live in the same database until cleanup).
- Purge: `POST https://api.cloudflare.com/client/v4/zones/{zone_id}/purge_cache` with `{"purge_everything":true}` and `Authorization: Bearer <token>`. Worker secrets `CLOUDFLARE_ZONE_ID` and `CLOUDFLARE_PURGE_TOKEN` (token permission: Zone, Cache Purge, Purge). Leave the existing `NUXT_STUDIO_*` Worker secrets in place for plan 2.
- No colour literals in `.vue` files; motion respects `prefers-reduced-motion`; shared logic in composables, never in a theme view.
- Docs and commits: sentence case headers, no em dashes, conventional commits, no AI attribution or co-author trailers.
- Commands: never `2>&1`; run multi-step shell as separate commands.
- `server/utils/*` modules that hold logic import everything explicitly (no Nitro auto-imports) so Vitest can load them; only `server/api`, `server/routes`, `server/middleware` and `server/plugins` use auto-imports.

### Rulings for the executor (verified or not)

- Verified in `node_modules`: `@nuxtjs/mdc/runtime` exports `parseMarkdown` and `createShikiHighlighter`; outside Nuxt its `#mdc-imports` import fails and is caught, so it runs in a Node script. `createShikiHighlighter` defaults to `createJavaScriptRegexEngine()`. @nuxt/content 3.17 stores `{ ...fromHast(parsed.body), toc: parsed.toc }` (from `minimark/hast`) and its `ContentRenderer` calls `toHast()` then `MDCRenderer`.
- Verified: Nitro's Cloudflare dev plugin gives `pnpm dev` a local D1 through `getPlatformProxy` (`event.context.cloudflare.env.DB`).
- Verified (Cloudflare docs): Cache API respects `Cache-Control` `s-maxage` on `cache.put`; Purge Everything removes Cache API entries in all data centres; the Cache API is a no-op on `workers.dev`; a Cache API hit still runs the Worker.
- Not verified, check while implementing: (1) whether wrangler applies drizzle-kit's `NNNN_name.sql` files as-is (expected yes; it ignores `meta/`); (2) whether `useAsyncData` inside an async Nuxt plugin hydrates cleanly (fallback: `useState` filled with `callOnce`); (3) whether `wrangler d1 migrations apply --local` prompts in CI (use `CI=true`, which auto-confirms).
- `tests/e2e/fixtures/seed.sql` is a test fixture generated once from today's content, so the e2e assertions on real projects keep working. It is not what the site serves and does not follow later edits; David asked for no content files in the repo, and this is the one exception, for tests only.
- Removing `not_found_handling` from `wrangler.toml` is required: with it set, unmatched navigations get `404.html` instead of the Worker (the reason Studio needed `run_worker_first`).

## Review Focus

1. A deploy leaves cached HTML pointing at `/_nuxt/*` files the new build no longer has. Expected: a new build never serves an older build's cache entries. (Task 7 test: the cache key contains the build id.)
2. D1 fails or the site row is missing or invalid. Expected: pages still render with the `default` theme and no board; a failing content read is a 500, never a 404, and is never cached. (Tasks 4, 7, 9 tests.)
3. Odd slugs: `/work/01-JUMP`, `/work/..%2Fabout`, `/writing/` with a trailing slash, a 300-character slug. Expected: a plain 404, no D1 query with the raw value. (Task 6 test.)
4. An autosave lands between `publish()` reading the draft and writing it. Expected: publish reports a conflict and the newer draft is kept. (Task 4 test.)
5. A response with `Set-Cookie`, `Cache-Control: private` or `no-store` (errors today, the admin in plan 2). Expected: never stored at the edge. (Task 7 test.)

---

### Task 1: Remove Nuxt Studio

**Files:**
- Delete: `server/middleware/00.studio-guard.ts`, `server/plugins/studio-error-scrub.ts`, `server/utils/studioGuard.ts`, `tests/unit/studioConfig.test.ts`, `tests/unit/studioDocument.test.ts`, `tests/unit/studioGuard.test.ts`, `tests/e2e/studioGuard.spec.ts`, `tests/e2e/studioPorts.ts`, `tests/e2e/studio-env/`, `docs/runbooks/studio-production.md`
- Modify: `nuxt.config.ts` (drop `nuxt-studio` module, the `relativeCwd` preview patch module, `studio`, `$production.studio`, `STUDIO_HEADERS` route rules, prerender `ignore`), `package.json` (drop `nuxt-studio`), `wrangler.toml` (drop `run_worker_first`), `content.config.ts` (drop `property()`/`.editor()` and Studio `.describe()` labels), `tests/e2e/playwright.config.ts` (one Worker server, no `--env-file`), `tests/e2e/worker.spec.ts` (drop the `/_studio` and `/sw.js` tests), `tests/unit/buildOutput.test.ts` (drop the Studio media-picker test), `tests/unit/noSecretsInBuild.test.ts` (FORBIDDEN keeps only `process.cwd()`), `.github/workflows/ci.yml` (drop the dummy `NUXT_STUDIO_*` build env and `studioDocument.test.ts` from "Check build output"), `.env.example` (drop the `NUXT_STUDIO_*` lines), `CLAUDE.md` and `README.md` (drop the Studio admin lines; say content editing returns with the admin in plan 2)

**Interfaces:**
- Produces: a build with no `/_studio`, `/__nuxt_studio/*` or `/sw.js` routes.

- [ ] **Step 1: Add the failing check** to `tests/unit/platformConfig.test.ts`:

```ts
it("has no Studio routes or module", () => {
  expect(read("wrangler.toml")).not.toContain("run_worker_first");
  expect(read("nuxt.config.ts")).not.toMatch(/nuxt-studio|_studio/);
  expect(JSON.parse(read("package.json")).dependencies).not.toHaveProperty("nuxt-studio");
});
```

- [ ] **Step 2: Run it.** `pnpm exec vitest run tests/unit/platformConfig.test.ts` - Expected: FAIL on `run_worker_first`.
- [ ] **Step 3: Delete and edit the files listed above.** Then `pnpm install`.
- [ ] **Step 4: Verify.** `pnpm test:unit`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test:e2e`, `pnpm test:e2e:worker` - Expected: all pass; `grep -rn "studio" app server nuxt.config.ts wrangler.toml` prints nothing.
- [ ] **Step 5: Commit.** `git add -A` then `git commit -m "chore: remove Nuxt Studio"`

---

### Task 2: Zod schemas in `shared/schemas/`

**Files:**
- Create: `shared/themeIds.ts`, `shared/schemas/about.ts`, `shared/schemas/work.ts`, `shared/schemas/writing.ts`, `shared/schemas/site.ts`, `shared/schemas/resume.ts`, `shared/schemas/index.ts`, `shared/types/content.ts`
- Modify: `app/themes/ids.ts` (re-export from `#shared/themeIds`), `content.config.ts` (import the schemas), `package.json` (add `zod` `4.6.6` as a dependency)
- Test: `tests/unit/schemas.test.ts`

**Interfaces:**
- Produces (`shared/schemas/index.ts`): `aboutSchema`, `workSchema`, `writingSchema`, `siteSchema`, `resumeSchema` and inferred types `AboutData`, `WorkData`, `WritingData`, `SiteData`, `ResumeData`. Fields are today's `content.config.ts` fields, plus `about.title: string`; `writingSchema` drops `draft` (status replaces it). `siteSchema.theme` is `z.enum(THEME_IDS).default("default")`.
- Produces (`shared/types/content.ts`):
  - `MinimarkBody = { type: "minimark"; value: unknown[]; toc?: { title: string; searchDepth: number; depth: number; links: unknown[] } }`
  - `AboutItem = AboutData & { body: MinimarkBody }`
  - `WorkItem = WorkData & { id: string; stem: string; body: MinimarkBody }` with `id = stem = "work/<slug>"`
  - `PostItem = WritingData & { id: string; stem: string; body: MinimarkBody }` with `stem = "writing/<slug>"`
  - `ResumeItem = ResumeData`; `Board = SiteData["board"]`; `SiteSettings = { theme: ThemeId; board: Board | null }`
  - `ContentIndexRows = { projects: { stem; title; year; role; stack; summary }[]; posts: { stem; title; date; excerpt; tags }[] }`
  - `ContentType = "about" | "work" | "writing" | "site" | "resume"`; `ContentRef = { type: "about" | "site" | "resume" } | { type: "work" | "writing"; slug: string }`
- Rule: nothing in `shared/` imports from `app/` or `server/`.

- [ ] **Step 1: Write the failing tests** in `tests/unit/schemas.test.ts`:
  - `"workSchema accepts a real work frontmatter"`: parses the frontmatter of `content/work/01-jump.md`; `featured` defaults to `false` when absent.
  - `"writingSchema rejects a non YYYY-MM-DD date"`: `"2026-1-2"` fails with message `date must be YYYY-MM-DD`.
  - `"aboutSchema rejects an empty portrait src"`: `{ src: "", alt: "x" }` fails.
  - `"siteSchema rejects an unknown theme"`: `theme: "neon"` fails; absent theme parses to `"default"`.
  - `"resumeSchema accepts content/resume.yml"`; `"resumeSchema rejects issued 2026"` (`issued must be YYYY-MM or YYYY-MM-DD`).
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/unit/schemas.test.ts` - Expected: FAIL, module not found.
- [ ] **Step 3: Implement** the schemas and types; point `content.config.ts` collections at them (`schema: workSchema` and so on; writing keeps a local `.extend({ draft: z.boolean().default(false) })` until Task 10 removes the file).
- [ ] **Step 4: Verify.** `pnpm test:unit`, `pnpm typecheck`, `pnpm build` - Expected: pass; build output unchanged in size order.
- [ ] **Step 5: Commit.** `git commit -m "refactor: move content schemas to shared/schemas"`

---

### Task 3: Drizzle schema, migrations and a test database

**Files:**
- Create: `drizzle.config.ts`, `server/db/schema.ts`, `server/db/migrations/0000_*.sql` (generated, plus `meta/`), `server/utils/db.ts`, `tests/server/testDb.ts`
- Modify: `package.json` (deps `drizzle-orm`; devDeps `drizzle-kit`, `miniflare` pinned to the version wrangler 4.177 uses, `tsx`; scripts below), `wrangler.toml` (`migrations_dir = "server/db/migrations"` in the D1 block; fix the stale "placeholder id" comment), `vitest.config.ts` (include `tests/server/**/*.test.ts`; coverage include `server/db/**`)
- Test: `tests/server/schema.test.ts`

**Interfaces:**
- Produces (`server/db/schema.ts`), table and column names fixed here:
  - Singletons `about`, `site`, `resume`: `id integer primary key` (always `SINGLETON_ID = 1`), `data text json` (published `AboutData` / `SiteData` / `ResumeData`, nullable), `draft text json` (nullable), `draft_updated_at integer timestamp_ms` (nullable), `published_at integer timestamp_ms` (nullable). `about` also has `body_md text`, `body_ast text json` (`MinimarkBody`).
  - `work`: `slug text primary key`, `status text` (`'draft' | 'published'`, not null, default `'draft'`), `title`, `year integer`, `role`, `stack text json`, `cover`, `featured integer boolean`, `summary`, `links text json`, `body_md`, `body_ast text json`, `draft`, `draft_updated_at`, `published_at`. Published columns nullable (a never-published row has only `draft`).
  - `writing`: `slug` pk, `status`, `title`, `date text`, `tags text json`, `excerpt`, `body_md`, `body_ast`, `draft`, `draft_updated_at`, `published_at`.
  - `Draft<T> = { data: T; bodyMd?: string }` is the `draft` column's type.
- Produces (`server/utils/db.ts`): `type Db = DrizzleD1Database<typeof schema>`; `createDb(d1: D1Database): Db`; `useDb(event: H3Event): Db` reading `event.context.cloudflare.env.DB` and throwing a 500 `createError` when the binding is missing.
- Produces (`tests/server/testDb.ts`): `createTestDb(): Promise<{ db: Db; d1: D1Database; dispose(): Promise<void> }>` - an in-memory Miniflare D1 (`new Miniflare({ modules: true, script: "export default {}", d1Databases: { DB: "test" } })`) migrated with `migrate()` from `drizzle-orm/d1/migrator` and `migrationsFolder: "server/db/migrations"`.
- Scripts: `db:generate` = `drizzle-kit generate`; `db:migrate:local` = `wrangler d1 migrations apply DB --local`; `db:migrate:remote` = `wrangler d1 migrations apply DB --remote`.

- [ ] **Step 1: Write the failing test** `tests/server/schema.test.ts` (`// @vitest-environment node`):
  - `"creates the five content tables"`: `sqlite_master` lists `about, site, resume, work, writing`; none starts with `_content_`.
  - `"stores and reads a draft-only writing row"`: insert `{ slug: "x", draft: { data: {...} }, draftUpdatedAt }`; read back `status === "draft"`, `title === null`, `draft.data.title` intact.
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/server/schema.test.ts` - Expected: FAIL, `server/db/schema` missing.
- [ ] **Step 3: Implement** the schema, then `pnpm db:generate` (name the migration `content_tables`).
- [ ] **Step 4: Verify.** `pnpm exec vitest run tests/server`, then `pnpm db:migrate:local` - Expected: tests pass; wrangler reports `0000_content_tables.sql` applied to the local database.
- [ ] **Step 5: Commit.** `git commit -m "feat: add D1 content tables with Drizzle migrations"`

---

### Task 4: Markdown rendering, content reads and publish

**Files:**
- Create: `server/utils/markdown.ts`, `server/utils/contentRepo.ts`, `server/utils/publish.ts`
- Modify: `package.json` (deps `@nuxtjs/mdc` `0.23.7`, `minimark`, `shiki` matching mdc's range)
- Test: `tests/server/markdown.test.ts`, `tests/server/contentRepo.test.ts`, `tests/server/publish.test.ts`

**Interfaces:**
- Consumes: `Db`, schema tables, `createTestDb()` (Task 3); schemas and types (Task 2).
- Produces (`markdown.ts`): `renderMarkdown(markdown: string): Promise<MinimarkBody>` - `parseMarkdown` from `@nuxtjs/mdc/runtime` with `contentHeading: false`, highlight `{ highlighter: createShikiHighlighter({ themes: [theme], langs }), theme: { default: <theme name> }, langs: [the 11 langs] }`, returns `{ ...fromHast(parsed.body), toc: parsed.toc }`. The highlighter is created once per isolate (module-level promise). Deep-clone the theme JSON (Shiki mutates it).
- Produces (`contentRepo.ts`), all reading published columns only, `status = 'published'` for work and writing:
  - `getAbout(db): Promise<AboutItem | null>`
  - `listWork(db): Promise<WorkItem[]>` (year desc)
  - `getWork(db, slug: string): Promise<WorkItem | null>`
  - `listPosts(db, opts?: { limit?: number }): Promise<PostItem[]>` (date desc)
  - `getPost(db, slug: string): Promise<PostItem | null>`
  - `getContentIndex(db): Promise<ContentIndexRows>` (no bodies)
  - `getSite(db): Promise<SiteSettings>` - `siteSchema.safeParse` of the row; missing or invalid row logs one `console.error` and returns `{ theme: "default", board: null }`
  - `getResume(db): Promise<ResumeItem | null>`
- Produces (`publish.ts`): `publish(db: Db, ref: ContentRef, now?: Date): Promise<PublishResult>` with `PublishResult = { ok: true; publishedAt: Date } | { ok: false; reason: "not-found" | "no-draft" | "conflict" } | { ok: false; reason: "invalid"; issues: z.core.$ZodIssue[] }`. Reads the row, validates `draft.data` with the type's schema, renders `draft.bodyMd` (about, work, writing; falls back to the published `body_md` when the draft has none), then one `UPDATE … SET <published columns>, status = 'published', draft = NULL, draft_updated_at = NULL, published_at = now WHERE <key> AND draft_updated_at = <value read>`; zero rows changed means `conflict`.

- [ ] **Step 1: Write the failing tests.**
  - `markdown.test.ts`: `"returns minimark with a toc"` (`type === "minimark"`, `toc.links[0].id === "the-rewrite"` for `## The rewrite`); `"highlights ts code with the site theme"` (serialised output contains a colour from `digitalseraph-dark.json`'s `tokenColors`); `"adds rel to external links"` (`rel` contains `nofollow` for `https://example.com`, as @nuxt/content does today); `"keeps inline html"` (`<kbd>K</kbd>` survives).
  - `contentRepo.test.ts`: `"listPosts never returns a draft"` (one published, one draft-only, one published-with-pending-draft: returns 2, and the third's published title, not its draft title); `"getPost returns null for a draft slug"`; `"listWork orders by year desc"`; `"getContentIndex has no body fields"`; `"getSite falls back to default when the row is missing"` and `"…when theme is not a ThemeId"`; `"items carry id and stem as work/<slug>"`.
  - `publish.test.ts`: `"publishes a valid draft and clears it"`; `"returns invalid with issues for a bad date and leaves the row unchanged"`; `"returns no-draft"`; `"returns not-found"`; `"returns conflict when draft_updated_at changed after the read"` (simulate by updating the row between read and write through a wrapped `db`); `"publishing a draft-only post makes it visible to listPosts"`.
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/server` - Expected: FAIL, modules missing.
- [ ] **Step 3: Implement** the three modules with the signatures above.
- [ ] **Step 4: Verify.** `pnpm exec vitest run tests/server --coverage` - Expected: pass; `server/utils/{markdown,contentRepo,publish}.ts` at or above 80% lines.
- [ ] **Step 5: Commit.** `git commit -m "feat: add content reads and publish over D1"`

---

### Task 5: One-time import script and the e2e seed

**Files:**
- Create: `scripts/import-content.ts`, `scripts/importSql.ts`, `tests/fixtures/content/` (synthetic: `about.md`, `site.yml`, `resume.yml`, `work/01-alpha.md`, `writing/2026-01-01-hello.md`, `writing/_drafts/2026-02-02-secret.md` with `draft: true`), `tests/e2e/fixtures/seed.sql` (generated)
- Modify: `package.json` (scripts below)
- Test: `tests/server/importSql.test.ts`

**Interfaces:**
- Consumes: schemas (Task 2), `renderMarkdown` (Task 4).
- Produces (`scripts/importSql.ts`):
  - `readContentDir(dir: string): Promise<ImportRow[]>` - parses every file, validates with the shared schema (throws one error listing every bad file and its zod issues), renders bodies. `writing/_drafts/*` and any `draft: true` post become `{ status: "draft", draft: { data, bodyMd } }` with null published columns; everything else is published with `published_at` = import time.
  - `toImportSql(rows: ImportRow[]): string` - one `INSERT … ON CONFLICT(<key>) DO UPDATE SET …` per row (re-running gives the same state); text literals escaped by doubling `'`; JSON columns as JSON text; a NUL character throws.
- CLI (`scripts/import-content.ts`, run with `tsx`): `--from <dir>` (default `content`), exactly one of `--local`, `--remote`, `--out <file>`. `--out` only writes SQL. `--local` / `--remote` write `.wrangler/import/content.sql` then run `wrangler d1 execute DB --local|--remote --file <it>`. `--remote` refuses unless `--yes` is passed (exit 4), so it never runs by accident. Exit codes: 0 ok, 1 failure, 2 usage.
- Scripts: `content:import` = `tsx scripts/import-content.ts`; `e2e:db` = migrations apply then execute `tests/e2e/fixtures/seed.sql`, both `--local --persist-to .wrangler/e2e`.

- [ ] **Step 1: Write the failing tests** `tests/server/importSql.test.ts`:
  - `"imports the fixture dir into D1 and reads it back"`: `toImportSql(await readContentDir("tests/fixtures/content"))` executed on `createTestDb()`; `listWork` returns `alpha`, `listPosts` returns only `hello`, `getPost("secret")` is null, the `secret` row has `status === "draft"`.
  - `"is idempotent"`: running the SQL twice leaves the same row count and values.
  - `"escapes quotes and keeps newlines"`: a summary `It's "fine"\nreally` round-trips exactly.
  - `"names every invalid file"`: a temp dir with two bad files rejects with both paths in the message.
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/server/importSql.test.ts` - Expected: FAIL.
- [ ] **Step 3: Implement** `importSql.ts` and the CLI.
- [ ] **Step 4: Generate the e2e seed and import locally.**
  - `pnpm content:import --out tests/e2e/fixtures/seed.sql` - Expected: file written, 5 work rows, 2 writing rows (both draft), 3 singletons.
  - `pnpm db:migrate:local` then `pnpm content:import --local` - Expected: wrangler reports the statements executed.
  - `pnpm exec wrangler d1 execute DB --local --command "SELECT slug, status FROM writing"` - Expected: 2 rows, both `draft`.
- [ ] **Step 5: Commit.** `git add scripts tests package.json` then `git commit -m "feat: add the one-time content import to D1"`

---

### Task 6: Public read API

**Files:**
- Create: `server/api/content/about.get.ts`, `server/api/content/work/index.get.ts`, `server/api/content/work/[slug].get.ts`, `server/api/content/writing/index.get.ts`, `server/api/content/writing/[slug].get.ts`, `server/api/content/site.get.ts`, `server/api/content/resume.get.ts`, `server/api/content/refs.get.ts`, `server/utils/slugParam.ts`
- Test: `tests/server/slugParam.test.ts`, additions to `tests/e2e/worker.spec.ts`

**Interfaces:**
- Consumes: `useDb`, `contentRepo` (Tasks 3-4).
- Produces: `GET /api/content/{about,site,resume,refs}`, `GET /api/content/work`, `GET /api/content/work/:slug`, `GET /api/content/writing?limit=n`, `GET /api/content/writing/:slug`. Bodies are exactly the repo return values. Missing item: `createError({ statusCode: 404 })`. `limit` must be an integer 1-50, else 400.
- Produces (`slugParam.ts`): `readSlug(event: H3Event): string` - returns the router param when it matches `/^[a-z0-9][a-z0-9-]{0,99}$/`, else throws a 404 before any query.

- [ ] **Step 1: Write the failing tests.**
  - `slugParam.test.ts`: `it.each(["01-JUMP", "..%2Fabout", "a/b", "", "x".repeat(101)])("rejects %s with 404")`; accepts `01-jump`.
  - `worker.spec.ts`: `"GET /api/content/work lists 5 projects, newest first"`; `"GET /api/content/writing/2026-03-12-first-post is 404 (a draft)"`; `"GET /api/content/writing lists no drafts"`; `"GET /api/content/work/01-JUMP is 404"`; `"GET /api/content/writing?limit=0 is 400"`.
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/server/slugParam.test.ts` - Expected: FAIL.
- [ ] **Step 3: Implement** the routes (thin: `readSlug`, `useDb`, repo call, 404).
- [ ] **Step 4: Verify.** `pnpm exec vitest run tests/server`, `pnpm build`, `pnpm test:e2e:worker` (local D1 imported in Task 5) - Expected: pass.
- [ ] **Step 5: Commit.** `git commit -m "feat: add the public content read API"`

---

### Task 7: Edge cache and `purgeSiteCache()`

**Files:**
- Create: `server/utils/edgeCache.ts`, `server/utils/purgeSiteCache.ts`, `server/middleware/10.edge-cache.ts`, `server/plugins/edge-cache.ts`
- Test: `tests/server/edgeCache.test.ts`, `tests/server/purgeSiteCache.test.ts`

**Interfaces:**
- Produces (`edgeCache.ts`):
  - `EDGE_TTL_SECONDS = 31_536_000`; `BROWSER_CACHE_CONTROL = "public, max-age=0, must-revalidate"`
  - `isCacheableRequest(method: string, path: string): boolean` - GET only; false for `/_nuxt/`, `/api/admin`, `/admin` and anything under them.
  - `isCacheableResponse(status: number, headers: Headers): boolean` - 200 only; false with `Set-Cookie`, or `Cache-Control` containing `private` or `no-store`.
  - `cacheKey(url: string, buildId: string): Request` - the request URL with `__build=<buildId>` added to its query.
  - `createEdgeCache(cache: Cache | undefined, buildId: string): { match(url: string): Promise<Response | undefined>; put(url: string, body: string, headers: Headers): Promise<void> }` - no-op when `cache` is undefined (Node dev, tests). Stored copy: `Cache-Control: public, s-maxage=EDGE_TTL_SECONDS`. Every response handed to a browser (hit or miss) carries `BROWSER_CACHE_CONTROL` and `x-edge-cache: HIT|MISS`.
- Middleware: on a cacheable request, `match()`; on a hit, send it with `sendWebResponse`. Plugin: Nitro `beforeResponse` hook; when request and response are cacheable, `event.waitUntil(put(...))` with the string body (objects are `JSON.stringify`ed with `application/json`; other bodies skipped). Build id: `useRuntimeConfig().app.buildId`. `cache` is `globalThis.caches?.default`.
- Produces (`purgeSiteCache.ts`): `purgeSiteCache(env: { CLOUDFLARE_ZONE_ID?: string; CLOUDFLARE_PURGE_TOKEN?: string }, fetcher: typeof fetch = fetch): Promise<{ ok: true } | { ok: false; reason: "not-configured" | "api-error"; status?: number }>`. Logs (`console.error`) every failure without the token.

- [ ] **Step 1: Write the failing tests.**
  - `edgeCache.test.ts` (fake `Cache` backed by a `Map` keyed by request URL): `"a hit from another build id is a miss"`; `"stores with s-maxage and serves with max-age=0"`; `it.each([404, 500, 302])("never stores status %i")`; `"never stores Set-Cookie, private or no-store responses"`; `"skips POST, /_nuxt/, /admin and /api/admin/x"`; `"is a no-op without a cache"`; `"marks hits HIT and misses MISS"`.
  - `purgeSiteCache.test.ts`: `"posts purge_everything to the zone endpoint with the bearer token"` (asserts URL `https://api.cloudflare.com/client/v4/zones/zone123/purge_cache`, method `POST`, body `{"purge_everything":true}`, header `Authorization: Bearer tok`); `"returns not-configured without a zone or token and makes no request"`; `"returns api-error with the status on a 403"`; `"returns api-error when the JSON says success: false"`; `"never logs the token"`.
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/server/edgeCache.test.ts tests/server/purgeSiteCache.test.ts` - Expected: FAIL.
- [ ] **Step 3: Implement** both utils, the middleware and the plugin.
- [ ] **Step 4: Verify.** `pnpm build`, `pnpm test:e2e:worker`, then add and run `worker.spec.ts` test `"a second GET /work is an edge cache HIT with max-age=0"` - Expected: pass (Miniflare implements `caches.default` locally).
- [ ] **Step 5: Commit.** `git commit -m "feat: cache pages at the edge and add purgeSiteCache"`

---

### Task 8: Run every e2e test against the Worker

The site still prerenders here; this moves the test harness first so the switch in Tasks 9-10 is tested end to end.

**Files:**
- Modify: `tests/e2e/playwright.config.ts` (one project `chromium`, no `E2E_TARGET`; `webServer.command` = `pnpm e2e:db && pnpm exec wrangler dev --port <port> --persist-to .wrangler/e2e`), `package.json` (drop `test:e2e:worker`; add `e2e:serve`), `.github/workflows/ci.yml` (one `e2e` job on the `worker-output` artifact; drop `static-output` and `e2e-worker`; lighthouse job runs on `worker-output`; budget check moves to the lighthouse job), `lighthouserc.json` (`startServerCommand: "pnpm e2e:serve"`, `startServerReadyPattern: "Ready on"`, URLs on `http://localhost:3000`, drop `/404.html`), `scripts/check-route-budget.mjs` (optional third argument `siteRoot`), `CLAUDE.md` and `README.md` (commands)

**Interfaces:**
- Produces: `pnpm test:e2e` runs all specs, including `worker.spec.ts` and `hydration.spec.ts`, against `wrangler dev` with the seeded `.wrangler/e2e` D1.
- CI budget step: start `pnpm e2e:serve` in the background, wait for port 3000, `curl -s http://localhost:3000/ -o index.html`, then `node scripts/check-route-budget.mjs index.html 122880 .output/public`.

- [ ] **Step 1: Run the current suite once on the Worker** with the new config to list failures. `pnpm build` then `pnpm test:e2e` - Expected: failures only where a spec assumed static serving; record them.
- [ ] **Step 2: Fix those specs** (no product code changes).
- [ ] **Step 3: Verify.** `pnpm test:e2e` - Expected: all pass (previous 164 static plus 19 Worker tests, minus the removed Studio ones, plus Task 6-7 additions).
- [ ] **Step 4: Verify the budget script.** `node scripts/check-route-budget.mjs .output/public/index.html 122880` (two-argument form still works) - Expected: exit 0.
- [ ] **Step 5: Commit.** `git commit -m "test: run all e2e tests against wrangler dev with a seeded D1"`

---

### Task 9: Pages, composables and feeds read from D1; server rendering

**Files:**
- Create: `app/components/ContentBody.vue`, `app/utils/fetchContent.ts`, `app/composables/useAboutSummary.ts`
- Modify: `app/composables/{useResume,useContentIndex,useBoard,useHomeContent,useSiblings}.ts`, `app/utils/contentIndex.ts` (row types from `#shared/types/content`), `app/pages/about.vue`, `app/pages/work/index.vue`, `app/pages/work/[slug].vue`, `app/pages/writing/index.vue`, `app/pages/writing/[slug].vue`, every theme view that imports `@nuxt/content` types or uses `<ContentRenderer>` (15 files under `app/themes/*/views/`), `app/themes/{living-type,departures-board}/views/HomeView.vue` (about summary via `useAboutSummary`), `server/routes/feed.xml.ts`, `server/routes/sitemap.xml.ts`, `nuxt.config.ts` (delete `nitro.prerender`), `wrangler.toml` (delete `not_found_handling`; keep `html_handling`)
- Test: `tests/unit/{useResume,useContentIndex,useBoard,useHomeContent,useSiblings}.test.ts` (rewritten with `registerEndpoint`), `tests/unit/fetchContent.test.ts`, `tests/unit/useAboutSummary.test.ts`, view tests (type imports; stub `ContentBody` instead of `ContentRenderer`), `tests/unit/platformConfig.test.ts`, `tests/unit/buildOutput.test.ts`, `tests/e2e/noDrafts.spec.ts` (replaces `noDraftsInBuild.spec.ts`), `tests/server/feeds.test.ts`

**Interfaces:**
- Consumes: the read API (Task 6), `ContentIndexRows` and item types (Task 2), `listPosts`/`listWork` (Task 4).
- Produces:
  - `ContentBody.vue`: prop `value: { body: MinimarkBody }`; renders `<MDCRenderer :body="toHast(value.body)" />` inside the same root tag `ContentRenderer` used (`div`).
  - `fetchOrNull<T>(url: string): Promise<T | null>` - `null` on 404, rethrows anything else.
  - `useAboutSummary()` - `useAsyncData("about-summary", () => $fetch("/api/content/about"), { pick: ["summary"] })`, returns `computed(() => data.value?.summary ?? "")`.
  - Composables keep their names, keys, signatures and return shapes; only the fetcher changes (`$fetch("/api/content/…")`). `useFeaturedWork` filters `/api/content/work` by `featured`; `useRecentPosts(limit)` calls `/api/content/writing?limit=<limit>`; `useContentIndex` calls `/api/content/refs` and maps with `toProjectRef`/`toPostRef`.
  - Pages keep their `useAsyncData` keys and 404 logic, using `fetchOrNull` for slug pages.
  - Feed and sitemap: same XML as today, from `listPosts(useDb(event))` and `listWork(useDb(event))`.

- [ ] **Step 1: Write the failing tests.**
  - `fetchContent.test.ts`: `"returns null on 404"`, `"rethrows a 500"`.
  - Composable tests: e.g. `useResume` - `registerEndpoint("/api/content/resume", () => resumeFixture)`; asserts the same shape assertions the current test makes. `useHomeContent`: `"useFeaturedWork returns only featured, newest first"`.
  - `feeds.test.ts`: `"feed.xml has no draft item"`, `"sitemap.xml lists published posts and every project"` (call the route handlers with an event whose `context.cloudflare.env.DB` is the test D1 from `createTestDb()` seeded through `toImportSql`).
  - `platformConfig.test.ts`: replace `"still prerenders every page by crawling links"` with `"does not prerender pages"` (`nuxt.config.ts` has no `prerender`); add `"sends unmatched requests to the Worker"` (`wrangler.toml` has no `not_found_handling`).
  - `buildOutput.test.ts`: keep the `_headers` tests; replace page-file checks with `"has no prerendered pages"` (`index.html`, `work/01-jump/index.html` absent). Move `"inlines the head script whose hash _headers pins"` to `worker.spec.ts` against `GET /`.
  - `noDrafts.spec.ts`: for each draft slug in the seed (`2026-02-04-second-post`, `2026-03-12-first-post`): page is 404, absent from `/writing`, `/sitemap.xml`, `/feed.xml`, `/api/content/writing`, `/api/content/refs`.
- [ ] **Step 2: Run.** `pnpm test:unit` - Expected: the new and rewritten tests FAIL.
- [ ] **Step 3: Implement** the changes listed above.
- [ ] **Step 4: Verify.**
  - `pnpm test:unit`, `pnpm exec vitest run tests/server`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test:e2e` - Expected: all pass.
  - `grep -rn "queryCollection\|ContentRenderer" app server` - Expected: no matches.
- [ ] **Step 5: Commit.** `git commit -m "feat: render pages from D1 through the content API"`

---

### Task 10: Remove @nuxt/content; render with @nuxtjs/mdc; runtime site theme

**Files:**
- Create: `app/composables/useSiteSettings.ts`
- Delete: `content.config.ts`, `app/themes/siteSettings.ts`, `tests/unit/siteSettings.test.ts`
- Modify: `package.json` (drop `@nuxt/content`; `yaml` stays a devDependency for the import script), `nuxt.config.ts` (modules: `@nuxtjs/mdc` replaces `@nuxt/content`; delete the `content` block, the Shiki import, `readSiteTheme`, `runtimeConfig.public.siteTheme`, the static `data-site-theme` / `data-theme-name` html attrs and the `nodeCompat` comment about @nuxt/content; add `mdc: { highlight: false, headings: { anchorLinks: { h1: false, h2: true, h3: true, h4: true, h5: false, h6: false } } }`), `app/plugins/theme.ts` (async; reads `useSiteSettings()`), `app/app.vue` (also holds `useSiteSettings()`; comment updated), `app/composables/useBoard.ts` (board from `useSiteSettings`), `tests/e2e/themeSwitch.spec.ts` (`SITE_DEFAULT` from `GET /api/content/site`), `tests/e2e/playwright.config.ts` (comment), `tests/unit/aboutPortrait.test.ts` (shape checks against `tests/e2e/fixtures/seed.sql`'s about row instead of `content/about.md`)
- Test: `tests/unit/useSiteSettings.test.ts`, `tests/unit/themePlugin.test.ts`

**Interfaces:**
- Produces: `useSiteSettings(): Promise<ComputedRef<SiteSettings>>` - `useAsyncData("site", () => $fetch<SiteSettings>("/api/content/site"))`; on error or empty data returns `{ theme: "default", board: null }`.
- Theme plugin: `store.initName(site.value.theme)`; `useHead({ htmlAttrs: { "data-site-theme": site.value.theme, "data-theme-name": () => store.active } })` so the SSR `<html>` carries both attributes before `HEAD_SCRIPT` runs.

- [ ] **Step 1: Write the failing tests.**
  - `useSiteSettings.test.ts`: `"returns the API settings"`; `"falls back to default and no board when the API fails"`.
  - `themePlugin.test.ts`: `"initialises the store with the D1 site theme"` (endpoint returns `departures-board`; `useThemeStore().siteTheme === "departures-board"`).
  - `worker.spec.ts`: `"SSR html carries data-site-theme from D1"` (equals `GET /api/content/site` theme).
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/unit/useSiteSettings.test.ts tests/unit/themePlugin.test.ts` - Expected: FAIL.
- [ ] **Step 3: Implement** the changes listed above; `pnpm install`.
- [ ] **Step 4: Prose parity check (manual, not committed).**
  - Before this task's edits, on the Task 9 commit: `pnpm build`, run `pnpm e2e:serve`, save `curl -s` of `/about` and `/work/01-jump` … `/work/05-editorial` into the scratch directory.
  - After the edits: rebuild, serve, fetch the same six pages, and diff the `div.prose` element of each (extract with a scratch Node script using `node-html-parser` or a regex on the container).
  - Expected: identical apart from `data-v-*` attributes. Any other difference (heading anchors, `rel`, Shiki spans, `<style>` from the highlighter) is fixed in `nuxt.config.ts` `mdc` options or `renderMarkdown`, not accepted.
- [ ] **Step 5: Verify.** `pnpm test:unit`, `pnpm exec vitest run tests/server`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test:e2e` - Expected: all pass; `grep -rn "@nuxt/content\|site.yml" app server nuxt.config.ts tests` prints nothing.
- [ ] **Step 6: Commit.** `git commit -m "feat: drop @nuxt/content and read the site theme from D1 at runtime"`

---

### Task 11: Delete `content/` and document the database

**Files:**
- Delete: `content/`
- Create: `docs/runbooks/content-database.md`
- Modify: `CLAUDE.md` (Conventions: content lives in D1, read via `/api/content/*` and `server/utils/contentRepo.ts`; drafts are rows with `status = 'draft'`; Departures board lines are the `site` row's `board`; new page steps load data through `/api/content/*`; Admin section points to plan 2 and the runbook), `README.md` (content section, commands, D1 setup), `.env.example` (`CLOUDFLARE_ZONE_ID=`, `CLOUDFLARE_PURGE_TOKEN=` with a one-line note each; never commit values), `tests/unit/schemas.test.ts` (read the fixture dir, not `content/`), `scripts/import-content.ts` (no default `--from`; it is required now)
- Test: `tests/unit/platformConfig.test.ts`

**Runbook `docs/runbooks/content-database.md` sections** (sentence case, no em dashes):
1. Overview: tables, draft and published columns, `status`, `publish()`, edge cache and purge.
2. Migrations: `pnpm db:generate` after editing `server/db/schema.ts`; `pnpm db:migrate:local`; `pnpm db:migrate:remote` (production, ask first).
3. Cutover import: from a worktree of `master` (`git worktree add ../dsv-content master`), `pnpm content:import --from ../dsv-content/content --remote --yes`; no Studio edits between import and merge.
4. Backups and restore: D1 Time Travel, `pnpm exec wrangler d1 time-travel info digitalseraph-vue-content` and `… restore digitalseraph-vue-content --timestamp <ISO>`; restore is followed by a cache purge.
5. Secrets: `CLOUDFLARE_ZONE_ID`, `CLOUDFLARE_PURGE_TOKEN` (`wrangler secret put`, token scoped to the zone with Cache Purge only). The `NUXT_STUDIO_*` secrets stay until plan 2 replaces them.
6. Plan: Workers Paid is required (server rendering needs more than 10 ms CPU). David upgrades in the dashboard (Workers & Pages, Plans) before the deploy.
7. Custom domain: the Cache API only works on `digitalseraph.com`, not `workers.dev`.
8. WAF: the existing rate-limit rule matches `/__nuxt_content/*/query` and `/__nuxt_studio/auth/*`, which no longer exist. Repoint it to `/api/content/*` now (and the admin sign-in path in plan 2). Do it in the dashboard; this plan does not change Cloudflare.
9. Optional cleanup after the deploy is confirmed: drop @nuxt/content's `_content_*` tables (list them first with `wrangler d1 execute DB --remote --command "SELECT name FROM sqlite_master"`).
10. Troubleshooting: stale page after publish (check purge result in `wrangler tail`), 500 on every page (D1 binding or migrations missing).

- [ ] **Step 1: Add the failing check** to `platformConfig.test.ts`: `it("keeps no content files in the repo", () => expect(existsSync("content")).toBe(false))`.
- [ ] **Step 2: Run.** `pnpm exec vitest run tests/unit/platformConfig.test.ts` - Expected: FAIL.
- [ ] **Step 3: Delete `content/`, write the runbook and the doc edits.**
- [ ] **Step 4: Full verification.** `pnpm test:coverage`, `pnpm exec vitest run tests/server`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm test:e2e`, `pnpm exec lhci autorun --config=lighthouserc.json` - Expected: all pass; coverage thresholds met; accessibility score 1.0 on every URL.
- [ ] **Step 5: Commit.** `git commit -m "docs: add the content database runbook and remove content files"`

---

### Task 12: Production cutover (each step needs David's yes)

No code. The executor prepares commands and stops before each outward step. Order matters: production must have tables, data and secrets before the merge deploys the new Worker.

- [ ] **Step 1: Confirm the database id (read-only).** `pnpm exec wrangler d1 info digitalseraph-vue-content` - Expected: its UUID equals `database_id` in `wrangler.toml`.
- [x] **Step 2: Workers Paid.** Already active on the account (David confirmed 2026-12-28).
- [ ] **Step 3 (David approves): remote migrations.** `pnpm db:migrate:remote` - Expected: `0000_content_tables.sql` applied.
- [ ] **Step 4 (David approves): remote import** from current `master` as in runbook section 3. Then `pnpm exec wrangler d1 execute DB --remote --command "SELECT slug, status FROM work"` - Expected: 5 rows, all `published`.
- [ ] **Step 5 (David approves): secrets.** `pnpm exec wrangler secret put CLOUDFLARE_ZONE_ID` and `pnpm exec wrangler secret put CLOUDFLARE_PURGE_TOKEN` (David types the values).
- [ ] **Step 6: Confirm CI is green on the branch** (`gh pr checks` or the Actions page).
- [ ] **Step 7 (David approves): merge and push** to `master` (squash, as David prefers).
- [ ] **Step 8: Post-deploy checks.** `curl -sI https://digitalseraph.com/work` twice - Expected: second response `x-edge-cache: HIT`; every page renders in all three themes; `/feed.xml` and `/sitemap.xml` list no draft.
- [ ] **Step 9: David repoints the WAF rule** (runbook section 8).

---

## Self-review

- Spec coverage: D1 source of truth (Tasks 3-5, 11), Drizzle and migrations (3), schemas in `shared/schemas/` (2), draft and published versions plus status (3-4), AST computed at publish and import (4-5), import local and remote then `content/` deleted (5, 11, 12), SSR and no prerender (9), Cache API keyed by URL and purge API (7), custom domain note (11), runtime site theme (10), feed and sitemap from D1 (9), composables via `$fetch` with same shapes (9), `@nuxtjs/mdc` with the Shiki theme (4, 10), removals (1, 10, 11), Workers Paid (11, 12). Admin, sign-in, CodeMirror, R2 and discard are plan 2.
- Types: `ContentRef`, `PublishResult`, `Db`, `MinimarkBody`, `SiteSettings`, `ContentIndexRows` are defined in Tasks 2-4 and used with the same names later.
- Review Focus lines each have a test in Tasks 4, 6, 7 or 9.
