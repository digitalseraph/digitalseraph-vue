# Admin area (Nuxt Studio) implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** David edits posts, projects, the résumé, the about page and the site settings (default theme, board lines) in the browser at `/_studio`. Each save is a git commit to `master`, which rebuilds the site.

**Architecture:**
- The site moves from `nitro.preset: "static"` to the Cloudflare Workers preset (`cloudflare_module`). It keeps `prerender.crawlLinks`, so every public page is still prebuilt as a static asset. Only Studio's routes, and @nuxt/content's query API if the build needs it, run as server code.
- `nuxt-studio` (MIT, self-hosted, 1.8.2) is configured for the GitHub repo `digitalseraph/digitalseraph-vue`, branch `master`. Login is GitHub OAuth, restricted to David's email.
- The work starts with a throwaway spike Worker. The real platform move happens only after the spike passes.

**Tech Stack:** Nuxt 4.7, @nuxt/content 3.17, `nuxt-studio@^1.8.2`, Nitro `cloudflare_module`, Wrangler, Cloudflare D1 (only if the spike shows it is needed), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-27-admin-and-themes-design.md`, sections 6 (6.1 platform move, 6.2 login, 6.3 what Studio edits, 6.4 media), 7, 8 ("Admin") and 9.

**Sources (checked 2026-12-27):**
- [Studio setup](https://nuxt.studio/setup)
- [Auth providers](https://nuxt.studio/auth-providers)
- [Git providers](https://nuxt.studio/git-providers)
- [Studio open-source announcement](https://content.nuxt.com/blog/studio-oss)
- [@nuxt/content on Cloudflare Workers](https://content.nuxt.com/docs/deploy/cloudflare-workers)

## Global Constraints

- **Studio config (`nuxt.config.ts`):**
  - `studio.route: "/_studio"`
  - `studio.repository: { provider: "github", owner: "digitalseraph", repo: "digitalseraph-vue", branch: process.env.NUXT_PUBLIC_STUDIO_REPOSITORY_BRANCH || "master", rootDir: "", private: false }`
  - The branch is read at **build time**: prerendered pages bake the public config, so a runtime-only var never reaches the Studio client (spike finding 1). `private: false` keeps the OAuth scope at `public_repo` (the repo is public).
  - `studio.git.commit.messagePrefix: "content:"`
  - Set the repository explicitly: Studio's CI auto-detection does not cover Cloudflare.
- **Login (secrets, never in the repo):** `NUXT_STUDIO_AUTH_GITHUB_CLIENT_ID`, `NUXT_STUDIO_AUTH_GITHUB_CLIENT_SECRET`, `NUXT_STUDIO_AUTH_GITHUB_MODERATORS` (David's email only; it is a comma-separated email list). OAuth callback path: `/__nuxt_studio/auth/github`.
- **Local secrets** go in `.env` (gitignored, already ignored) and `.dev.vars` for Wrangler. Add `.dev.vars` to `.gitignore` if it is missing. Commit an `.env.example` with the names only.
- **Spike Worker:** `digitalseraph-vue-studio-spike` on workers.dev, deployed with its own config file `wrangler.spike.toml`. Never deploy with `wrangler.toml` or `wrangler.staging-migrate.toml` in this plan: the first is production and the second uses the production name.
- **External actions need David** (stop and ask; never do them silently):
  - creating GitHub OAuth apps
  - any `wrangler deploy`, `wrangler secret put` or `wrangler d1 create` against his account
  - changing Cloudflare dashboard settings
  - pushing
- **Public site unchanged:**
  - Every public route is still prerendered with the same HTML.
  - The theme system, head script and CSP hash are unchanged.
  - The e2e suite stays green against the built output.
  - The route JS budget (122880 bytes gzip on `index.html`) still holds.
  - `/_studio` is excluded from the route budget, the sitemap and indexing (`noindex`).
- **Workers settings kept:** `html_handling = "drop-trailing-slash"`, `not_found_handling = "404-page"`.
- **No secrets in the repo**, including in tests, fixtures and docs (use placeholders).
- **Spike findings are binding:** `docs/superpowers/specs/2026-12-27-studio-spike-findings.md`. Its "Working config" section is the config to use.
- **Gates for every code task:** `pnpm typecheck`, `pnpm lint` and `pnpm test:unit` stay green. Coverage stays at 80 (branches 75).

## Review Focus

1. **A non-David GitHub account signs in.** It is refused. Pinned by the manual checklist in Task 1 and Task 5.
2. **Static routes after the preset change.** `/`, `/work/01-jump`, `/writing`, `/404.html` are still served as prebuilt HTML with the same headers (`_headers` still applies), and unknown paths still give the 404 page, not a Worker error. Pinned in Task 2 by a build-output test and by e2e.
3. **Client navigation between content pages after the move.** Content queries still resolve in the browser (no 500 from a missing D1 binding). Pinned by Task 1's spike checklist and Task 2's e2e against `wrangler dev`.
4. **A Studio edit to `site.yml` sets an invalid theme.** The build fails loudly (the existing `readSiteTheme` throw) and production keeps the last good deploy. Pinned in Task 3 by a unit test plus a runbook note.
5. **Secrets leaking.** No client id, secret or email lands in the repo or the client bundle. Pinned by a unit test in Task 3 that greps the built `.output/public` for the env var values used in the test build.

---

### Task 1: Spike on a throwaway Worker (stop on failure)

A spike, on its own branch `spike/studio-workers`, never merged. Its output is a findings document that is committed to the docs branch.

**Files:**
- Spike branch only: `nuxt.config.ts`, `package.json`, `wrangler.spike.toml`
- Commit to the plan branch: `docs/superpowers/specs/2026-12-27-studio-spike-findings.md`

- [ ] **Step 1: Prepare locally.**
  - Add `nuxt-studio@^1.8.2`.
  - Set `nitro.preset: "cloudflare_module"`, keeping `prerender: { crawlLinks: true, routes: ["/", "/404.html"] }` as today.
  - Add the `studio` block from Global Constraints.
  - Run `pnpm build`.
  - Record what `.output/` contains: whether the server is `.output/server/index.mjs`, where Nitro writes its wrangler config (`deployConfig`), and whether prerendered HTML is still in `.output/public`.
- [ ] **Step 2: Run locally with Wrangler.** `wrangler dev` with `wrangler.spike.toml` (name `digitalseraph-vue-studio-spike`, `main` and `assets` per Step 1's findings).
  - Check that `/`, `/work/01-jump` and a client navigation from `/work` to `/work/01-jump` work.
  - Check that `/_studio` loads.
  - Record any `@nuxt/content` error about a missing database. If one appears, add a local D1 binding `DB` (`[[d1_databases]]` in `wrangler.spike.toml`, `nitro.cloudflare` or `content.database` per the [Workers guide](https://content.nuxt.com/docs/deploy/cloudflare-workers)) and repeat.
- [ ] **Step 3: STOP. Ask David** (one message, plain list):
  1. Create a GitHub OAuth app "digitalseraph Studio spike" with callback `https://digitalseraph-vue-studio-spike.<his-subdomain>.workers.dev/__nuxt_studio/auth/github`, and share the client id.
  2. Approve `wrangler deploy -c wrangler.spike.toml`, plus `wrangler d1 create digitalseraph-vue-studio-spike` if Step 2 needed D1.
  3. Set the three secrets with `wrangler secret put … -c wrangler.spike.toml`. David runs these himself, so the secret never passes through the session.
- [ ] **Step 4: Deploy and run the manual checklist on the spike URL.** Record each result:
  - Prerendered pages load, client navigation works, and an unknown path gives the 404 page.
  - David signs in at `/_studio` with his GitHub account. A second GitHub account (or David with the moderator list set to another email) is refused.
  - Editing a draft post's title in Studio and publishing creates a commit with message prefix `content:`. Make the commit **on a throwaway branch**: set `NUXT_PUBLIC_STUDIO_REPOSITORY_BRANCH=studio-spike` for the spike so `master` is untouched.
  - Editing `site.yml` `board.status` in Studio shows a form generated from the schema, and commits.
  - An image upload lands in `public/` in the commit.
- [ ] **Step 5: Write the findings doc.**
  - Pass or fail per checklist line.
  - Exact working config: preset, `main`, assets, D1 yes or no with binding name and the config key that worked, and the Nitro output paths.
  - Anything that contradicted the spec.
  - If any core item (login, edit, commit, content queries) fails, **stop the plan and report to David** (spec 6.1).
- [ ] **Step 6: Commit** the findings doc on the plan branch: `docs: record the Studio on Workers spike findings`.

### Task 2: Move the site to the Workers preset

Uses the spike's recorded config. No Studio yet.

**Files:**
- Modify: `nuxt.config.ts`, `wrangler.toml`, `package.json` (scripts), `.github/workflows/ci.yml`, `tests/e2e/playwright.config.ts` (only if the output path changed), `scripts/check-route-budget.mjs` (only if paths changed)
- Test: `tests/unit/platformConfig.test.ts`, new `tests/unit/buildOutput.test.ts` (runs after a build; skipped when `.output` is absent)

**Interfaces:**
- Produces:
  - `pnpm build` is the production build (Nitro `cloudflare_module`).
  - `pnpm generate` is no longer used in CI.
  - `wrangler.toml` gains `main` and keeps `[assets]` with the two handling settings, plus `[[d1_databases]]` with binding `DB` only if the spike needed it. The `database_id` is a placeholder David fills in at the production switch (Task 4 runbook). A placeholder id keeps local and CI builds working.

- [ ] **Step 1: Write the failing tests.**
  - `platformConfig.test.ts` asserts:
    - nuxt.config's preset is `cloudflare_module`
    - `prerender.crawlLinks` is true
    - `wrangler.toml` has `main`, `assets.directory`, `html_handling = "drop-trailing-slash"`, `not_found_handling = "404-page"`
    - if D1 is used, a `DB` binding
  - `buildOutput.test.ts` asserts, after a build:
    - `.output/public/index.html`, `work/01-jump/index.html`, `writing/index.html`, `404.html` and `_headers` exist
    - `index.html` contains the head script whose hash `_headers` pins
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** Switch the preset, update `wrangler.toml`, and update the CI `build` job to `pnpm build`, keeping the route budget step on `.output/public/index.html`. The e2e job keeps serving `.output/public` statically: the prerendered HTML is what visitors get.
  - Carry the spike's fixes (findings doc, "Working config"): `build.transpile: ["pinia"]`; `"/404.html"` in `prerender.routes`; `nitro.cloudflare.nodeCompat: true`; `compatibility_flags = ["nodejs_compat"]` in `wrangler.toml`; `[[d1_databases]]` binding `DB` (D1 is needed) with a placeholder `database_id`; `.wrangler/` in `.gitignore`. `platformConfig.test.ts` also asserts the `nodejs_compat` flag and the `DB` binding.
  - **Hydration mismatch on `/`** (finding 8): the Workers build logs `Hydration completed but contains mismatches.` on `/`; the static build does not. Find the cause and fix it. Add an e2e assertion (static and worker projects) that `/` logs no hydration mismatch warning.
  - **Duplicate `_headers` rule** (finding 9): Nitro appends its own rules, including a second `/_nuxt/builds/*`. Ruling: our `public/_headers` wins; turn off or override Nitro's generated rules so `.output/public/_headers` has one rule per path. `buildOutput.test.ts` asserts no path pattern appears twice in `_headers`.
- [ ] **Step 4: Add a Worker-runtime e2e smoke test.**
  - A Playwright project `worker` (not in the default run) uses `wrangler dev --port 3200` as its `webServer`.
  - It checks: `/` 200; `/work` → click `/work/01-jump` (client navigation) shows the project h1; `/nope` shows the 404 page.
  - Run it locally and in CI as a separate job.
- [ ] **Step 5: Run all gates.** `pnpm build`, the route budget, `E2E_PORT=3100 pnpm test:e2e` (static), and the worker project. Expected: all green.
- [ ] **Step 6: Commit** `build: move to the Cloudflare Workers preset with prerendered pages`

### Task 3: Add Nuxt Studio

**Files:**
- Modify: `nuxt.config.ts`, `package.json`, `.gitignore`, `public/_headers` (only if `/_studio` needs its own headers), `content.config.ts` (field descriptions only)
- Create: `.env.example`
- Test: `tests/unit/studioConfig.test.ts`, `tests/unit/siteSettings.test.ts` (extend), `tests/unit/noSecretsInBuild.test.ts`

**Interfaces:**
- Produces: `/_studio` (Studio UI, server-rendered), `/__nuxt_studio/auth/github` (OAuth callback). There are no other app changes.

- [ ] **Step 1: Write the failing tests.**
  - `studioConfig.test.ts` asserts:
    - the `studio` block equals the Global Constraints values (route, repository, `git.commit.messagePrefix: "content:"`)
    - `nuxt-studio` is in `modules`
    - `/_studio` is excluded from prerender and from the sitemap (if a sitemap exists)
    - `/_studio` gets `noindex` (route rule `robots: false` or an `X-Robots-Tag` header)
  - `siteSettings.test.ts` adds a case: `readSiteTheme("theme: nope")` throws, naming the allowed ids. This guards a bad Studio edit.
  - `noSecretsInBuild.test.ts` (runs after a build made with dummy values `test-client-id`, `test-client-secret`, `moderator@example.com`): no file under `.output/public` contains any of those strings.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Install `nuxt-studio@^1.8.2` and add the config.
  - Add `.describe()` text to the `site` schema fields so Studio's form labels read well: "Default theme for visitors", "Board line 1: name", "Board line 2: title", "Board line 3: status".
  - Add `.env.example` with the three variable names and empty values.
  - Make sure the route budget, e2e and theme boundary tests ignore `/_studio`.
  - Carry the spike's Studio fixes (findings doc): `$production: { studio: { media: { publicUrl: "/" } } }`; the inline module that strips the repo root from @nuxt/content's `content/preview.mjs` `cwd` values; `run_worker_first = ["/_studio", "/_studio/*", "/__nuxt_studio/*"]` in `wrangler.toml`. `noSecretsInBuild.test.ts` also asserts no file under `.output/public` contains the absolute repo root path (`process.cwd()`).
  - **Block `description` (David's decision):** a Studio save must not add a `description` field to a file's frontmatter (finding 3: Studio writes the description @nuxt/content derives from the first paragraph). Find where it comes from and stop it, without changing how pages render. Pin it with a unit test on the code path Studio uses to serialize a document (a work file round-trips with no `description` key).
  - **Double sign-in** (finding 2): every login hit `/__nuxt_studio/auth/github` twice in the same second, and GitHub returned 429 on the token exchange. Find the cause (Studio client, our route config, `run_worker_first`, or a redirect) and fix it if it is ours. If it is inside nuxt-studio, record it in the runbook with the workaround (clear site data, wait a minute) and link an upstream issue search; do not patch `node_modules`.
  - Accepted as-is (David): Studio sorts frontmatter keys, rewrites inline arrays as block lists, and adds a `Co-authored-by: Nuxt Studio` trailer.
- [ ] **Step 4: Run locally.**
  - `pnpm dev`: `/_studio` opens in dev mode and edits write to local files. Check by editing a draft's title, then revert with git.
  - `pnpm build` plus all gates, including the static e2e and the worker smoke test.
- [ ] **Step 5: Commit** `feat: add Nuxt Studio for in-browser content editing`

### Task 4: Production switch runbook and cleanup steps

**Files:**
- Create: `docs/runbooks/studio-production.md`
- Modify: `CLAUDE.md` (a short "Admin" section linking the runbook), `README.md` (one line on editing content)

- [ ] **Step 1: Write the runbook** with exact, copyable steps for David. No secret values, only placeholders.
  1. Create the production GitHub OAuth app. Callbacks: `https://digitalseraph.com/__nuxt_studio/auth/github` and `http://localhost:3000/__nuxt_studio/auth/github`.
  2. If D1 is used: run `wrangler d1 create digitalseraph-vue-content`, then put the id in `wrangler.toml` (a small PR).
  3. In the Cloudflare dashboard, Workers Builds for `digitalseraph-vue`:
     - build command `pnpm build`
     - deploy command per the spike findings (e.g. `npx wrangler deploy`)
     - Node version 24
  4. Set the Worker secrets `NUXT_STUDIO_AUTH_GITHUB_CLIENT_ID`, `…_CLIENT_SECRET` and `…_MODERATORS`, with `wrangler secret put` or in the dashboard.
  5. Deploy, then run the checklist:
     - public pages and headers (the curl checks from the foundation plan)
     - sign in at `/_studio`
     - a second account is refused
     - edit `site.yml` `board.status`, publish, and see the commit `content: …` on `master` and the rebuild going live
  6. **Rollback:** revert the merge commit and restore the build command to `pnpm generate` with output `.output/public`.
  7. **Cleanup after production works:** `wrangler delete --name digitalseraph-vue-studio-spike`, delete the spike OAuth app, delete the `studio-spike` branch, and delete D1 `digitalseraph-vue-studio-spike` if one was created.
  8. **Editing note:**
     - every Studio publish commits to `master` and triggers a build
     - an invalid theme value fails the build and the previous deploy stays live
     - drafts go in `content/writing/_drafts/` with `draft: true`
- [ ] **Step 2: Commit** `docs: add the Studio production switch runbook`

### Task 5: Verification

**Files:**
- Modify: none, unless a gate fails.

- [ ] **Step 1: Run all gates** on the branch: typecheck, lint, coverage, `pnpm build`, route budget, static e2e (`E2E_PORT=3100`) and the worker smoke project. Record the numbers.
- [ ] **Step 2: Check public HTML.** Diff the prerendered HTML of `/`, `/work/01-jump` and `/resume` against the last static build from `master`, ignoring build hashes. Expected: no content differences.
- [ ] **Step 3: Write a short verification note** at the end of the runbook: the date, numbers, and what is left for David (the runbook steps).
