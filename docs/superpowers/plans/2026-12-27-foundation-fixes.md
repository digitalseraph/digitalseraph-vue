# Foundation Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the visible breakage, platform/CI gaps and data/correctness bugs (Phases 1-3 of the site review) so the theme system can be built on a sound base.

**Architecture:** Mostly targeted fixes in place. Two new shared pieces later plans build on: `useContentIndex()`, one lightweight content query shared by the palette, résumé terminal, error page and prev/next navigation; and a client-only motion plugin. CI gains typecheck, lint, coverage and end-to-end tests against the built output.

**Tech Stack:** Nuxt 4, Vue 3.5, Pinia 3, Tailwind v4, @nuxt/content v3, Vitest 4 + @nuxt/test-utils, Playwright, Cloudflare Workers static assets, GitHub Actions, pnpm 10.

**Spec:** `docs/superpowers/specs/2026-12-27-site-review-findings.md` (Phases 1-3), prerequisite for `docs/superpowers/specs/2026-12-27-admin-and-themes-design.md`.

**Branch:** `fix/foundation-phases-1-3`, cut from `master` after the design-doc branch merges.

## Global Constraints

- Colours and type only through tokens in `app/assets/css/tokens.css`. No inline colours in components (project `CLAUDE.md`).
- All motion respects `prefers-reduced-motion`.
- WCAG 2.2 AA: text contrast at least 4.5:1, visible focus, keyboard reachable.
- Node 24 (`.nvmrc` = 24.18.0) is the CI and deploy runtime. Tests must also pass locally on Node 26.
- Commit messages use Conventional Commits, with no AI attribution trailers.
- Out of scope: findings item 5 (employer-internal content), which waits on David's decision, and Content-Security-Policy, which moves to the themes plan once the inline scripts settle.

## Review Focus

1. **Visitor with storage blocked** (Safari private mode, or `localStorage` throwing): the theme toggle still works for the session and nothing throws. Tested in Task 12.
2. **Keyboard user on `/resume`:** Tab and Shift+Tab leave the prompt when it's empty, and Esc leaves it at any time. Tested in Task 4.
3. **Cmd/Ctrl+K on a post or project page:** opens the palette and does not navigate. Tested in Task 13.
4. **Phone at 390px on `/resume`:** no sideways scroll. Tested in Task 2.
5. **Unknown slug or a draft post's URL:** returns the 404 page, and its "did you mean" link goes to the suggestion, not `/`. Tested in Task 13.

---

## Phase 1: visible breakage

### Task 1: Make the type scale apply

**Files:**
- Modify: every `app/**/*.vue` file containing `text-[var(--text-display-xl|display-l|display-m|body-l|body|mono-l|mono|label)]` (74 uses; find them with the grep in Step 3)
- Modify: `app/assets/css/tokens.css` (`--color-text-dim` and the light `--text-dim`)
- Create: `tests/unit/typeScaleClasses.test.ts`

**Interfaces:**
- Produces: the convention later plans rely on. Size utilities are the `@theme`-generated `text-display-xl`, `text-display-l`, `text-display-m`, `text-body-l`, `text-body`, `text-mono-l`, `text-mono` and `text-label`. Colour utilities stay `text-[var(--text)]`, `text-[var(--text-muted)]`, `text-[var(--text-dim)]` and `text-[var(--accent)]`.

- [ ] **Step 1: Write the failing guard test**

```ts
// tests/unit/typeScaleClasses.test.ts
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const SIZE_VAR = /text-\[var\(--text-(display-xl|display-l|display-m|body-l|body|mono-l|mono|label)\)\]/;

function vueFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? vueFiles(p) : p.endsWith(".vue") ? [p] : [];
  });
}

describe("type scale classes", () => {
  it("never uses text-[var(--text-<size>)], which Tailwind v4 compiles to color", () => {
    const offenders = vueFiles("app").filter((f) => SIZE_VAR.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
```

- [ ] **Step 2: Run it and confirm it fails**

Run: `pnpm vitest run tests/unit/typeScaleClasses.test.ts`
Expected: FAIL, listing about 30 files.

- [ ] **Step 3: Replace each size class**

Find them with `grep -rnE 'text-\[var\(--text-(display-xl|display-l|display-m|body-l|body|mono-l|mono|label)\)\]' app`. Map `text-[var(--text-X)]` to `text-X`. Leave colour classes alone.

- [ ] **Step 4: Fix `--text-dim` contrast in `tokens.css`**

- Dark: `--color-text-dim: #858585` (5.11:1 on `#111114`).
- Light: `--text-dim: #6b6b6b` (4.89:1 on `#f5f5f4`).
- Update the comment in `tokens.css` that states light accent contrast: `#15803d` on `#fafaf9` is 4.80:1, not 5.2:1.

- [ ] **Step 5: Verify**

Run: `pnpm vitest run tests/unit/typeScaleClasses.test.ts && pnpm generate`
Expected: PASS. Then run `grep -o 'text-display-l{[^}]*}' .output/public/_nuxt/entry.*.css`; the output shows `font-size`, not `color`.

- [ ] **Step 6: Commit**

```bash
git add app tests/unit/typeScaleClasses.test.ts
git commit -m "fix: apply type scale utilities and raise text-dim contrast"
```

### Task 2: Fix the /resume layout on desktop and phones

**Files:**
- Modify: `app/pages/resume.vue:21-26`
- Modify: `app/components/resume/ResumeTerminal.vue` (root grid and children), `app/components/resume/ResumeSidebar.vue`, `app/components/resume/ResumePrompt.vue` (input wrapper)
- Test: `tests/e2e/resume.spec.ts`

- [ ] **Step 1: Write the failing end-to-end tests**

```ts
test("résumé terminal keeps its two-column grid at 1440", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/resume");
  const display = await page.locator("main > div > :first-child").evaluate((el) => getComputedStyle(el).display);
  expect(display).toBe("grid");
});

test("résumé page has no sideways scroll at 390", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/resume");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
```

- [ ] **Step 2: Run them and confirm they fail**

Run: `pnpm test:e2e -- resume.spec.ts`
Expected: both FAIL (`block`; overflow about 111px).

- [ ] **Step 3: Fix the layout**

- In `resume.vue`, replace the scoped `.screen-only` style with Tailwind's `print:hidden` on `<ResumeTerminal>`.
- Add `min-w-0` to the terminal's grid children and to the prompt's flex input.
- Give the sidebar strip `overflow-x-auto` below the `md` breakpoint.

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `pnpm test:e2e -- resume.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git commit -am "fix: keep résumé grid and stop sideways scroll on phones"
```

### Task 3: Hide placeholder posts and handle an empty writing list

**Files:**
- Modify: `content/writing/2026-02-04-second-post.md`, `content/writing/2026-03-12-first-post.md` (frontmatter `draft: true`)
- Modify: `app/components/landing/WritingTeaser.vue` (render nothing when there are no posts)
- Modify: `app/pages/writing/index.vue` (empty state)
- Test: `tests/e2e/smoke.spec.ts`

- [ ] **Step 1: Write the failing end-to-end tests**

```ts
test("home hides the writing section when there are no published posts", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "recent writing" })).toHaveCount(0);
});

test("writing index shows an empty state", async ({ page }) => {
  await page.goto("/writing");
  await expect(page.getByText("No posts yet.")).toBeVisible();
});
```

- [ ] **Step 2: Run them and confirm they fail**

Run: `pnpm test:e2e -- smoke.spec.ts`
Expected: FAIL.

- [ ] **Step 3: Implement the changes**

- Set `draft: true` on both posts.
- `WritingTeaser.vue`: wrap the section in `v-if="posts?.length"`.
- `writing/index.vue`: when `postsByYear` is empty, render a `<p>` with the exact text `No posts yet.`

- [ ] **Step 4: Run the tests, confirm they pass, then commit**

Run: `pnpm test:e2e -- smoke.spec.ts`
Expected: PASS.

```bash
git commit -am "fix: unpublish placeholder posts and add empty writing state"
```

### Task 4: Release the keyboard from the résumé prompt

**Files:**
- Modify: `app/components/resume/ResumePrompt.vue:50-63` (the `onKey` Tab branch; add an Escape branch)
- Test: `tests/component/ResumePrompt.test.ts`

**Interfaces:**
- Consumes: the existing props `modelValue`, `commands`, `projectSlugs` and `postSlugs`, and `getCompletions` from `app/utils/tabComplete.ts`.

- [ ] **Step 1: Write the failing tests**

Add these cases to the existing describe block, mounting `ResumePrompt` the way the file already does:
- `Tab on an empty prompt is not prevented`: dispatch `keydown` with `key: "Tab"` and `modelValue: ""`. Expect `event.defaultPrevented` to be `false`.
- `Shift+Tab is never prevented`: `modelValue: "who"`, with `shiftKey: true`. Expect `defaultPrevented` to be `false`.
- `Tab with text still completes`: `modelValue: "who"`. Expect `defaultPrevented` to be `true`, and an `update:modelValue` event emitted with `"whoami"`.
- `Escape blurs the input`: focus the input, dispatch `key: "Escape"`. Expect `document.activeElement` not to be the input.

- [ ] **Step 2: Run them and confirm the first, second and fourth fail**

Run: `pnpm vitest run tests/component/ResumePrompt.test.ts`

- [ ] **Step 3: Change the key handling**

- Only `preventDefault` and complete when `e.key === "Tab" && !e.shiftKey && props.modelValue.trim() !== ""`.
- Add `if (e.key === "Escape") inputEl.value?.blur()`, using the component's input ref.
- Keep the focus on mount. Escape and the free Tab are the ways out.

- [ ] **Step 4: Run the tests, confirm they pass, then commit**

Run: `pnpm vitest run tests/component/ResumePrompt.test.ts`
Expected: PASS.

```bash
git commit -am "fix: let keyboard users leave the résumé prompt"
```

---

## Phase 2: platform and CI

### Task 5: Cache and security headers, trailing slashes and the 404 page

**Files:**
- Create: `public/_headers`
- Modify: `wrangler.toml` (the `[assets]` table)
- Create: `tests/unit/platformConfig.test.ts`

- [ ] **Step 1: Write the failing config test**

It asserts that:
- `public/_headers` contains the `/_nuxt/*` rule with `Cache-Control: public, max-age=31536000, immutable`
- a `/_nuxt/builds/*` rule removes that header (`! Cache-Control`) and sets `Cache-Control: public, max-age=0, must-revalidate`
- `/fonts/*` gets `max-age=2592000`
- `/*` sets `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- `wrangler.toml` contains `html_handling = "drop-trailing-slash"` and `not_found_handling = "404-page"`

Read the files with `readFileSync` and use `toContain`.

- [ ] **Step 2: Run it and confirm it fails**

Run: `pnpm vitest run tests/unit/platformConfig.test.ts`

- [ ] **Step 3: Write both files to satisfy the test**

Then run `pnpm generate`. Confirm that `.output/public/_headers` and `.output/public/404.html` exist. If `404.html` is missing, add `"/404.html"` to `nitro.prerender.routes` in `nuxt.config.ts`.

- [ ] **Step 4: Run the test, confirm it passes, then commit**

```bash
git add public/_headers wrangler.toml tests/unit/platformConfig.test.ts nuxt.config.ts
git commit -m "feat: add cache and security headers, drop trailing-slash redirects, serve 404 page"
```

- [ ] **Step 5: Verify after the next deploy (manual, David)**

- `curl -sI https://digitalseraph.com/writing` returns 200 with no redirect.
- `curl -sI https://digitalseraph.com/nope` returns 404 with a non-zero `content-length`.
- `curl -sI` on any `/_nuxt/*.js` shows `immutable`.

### Task 6: Typecheck and lint in CI

**Files:**
- Modify: `package.json` (dev dependencies `vue-tsc`, `@nuxt/eslint`, `eslint`; scripts `typecheck: "nuxt typecheck"` and `lint: "eslint ."`)
- Create: `eslint.config.mjs` (`withNuxt()` from `./.nuxt/eslint.config.mjs`)
- Modify: `nuxt.config.ts` (add `@nuxt/eslint` to `modules`)
- Modify: `.github/workflows/ci.yml` (a new `check` job running `pnpm typecheck` and `pnpm lint`)
- Modify: any source file with type or lint errors

- [ ] **Step 1: Install and run both**

Run: `pnpm typecheck`, then `pnpm lint`.
Expected: errors are listed. This is the "failing test" for the task.

- [ ] **Step 2: Fix every error in place, then re-run**

- Prefer real types over casts.
- Derive the résumé type from the content collection (`import type { ResumeCollectionItem } from "@nuxt/content"`), and delete the duplicate interface in `app/types/resume.ts` if it adds nothing.
- Don't disable lint rules wholesale. Each inline disable carries a reason.

Expected: both commands exit 0.

- [ ] **Step 3: Add the CI job and commit**

```bash
git commit -am "ci: add typecheck and lint"
```

### Task 7: Coverage thresholds, and theme tests on Node 25+

**Files:**
- Modify: `package.json` (dev dependency `@vitest/coverage-v8`; script `test:coverage: "vitest run --coverage"`)
- Modify: `vitest.config.ts`
- Modify: `tests/unit/theme.test.ts`
- Modify: `.github/workflows/ci.yml` (the `unit` job runs `pnpm test:coverage`)

- [ ] **Step 1: Reproduce the Node 26 failure**

Run: `pnpm vitest run tests/unit/theme.test.ts`
Expected: FAIL with `Cannot read properties of undefined (reading 'clear')`.

- [ ] **Step 2: Fix the test setup**

In `beforeEach`, add `vi.stubGlobal("localStorage", window.localStorage)` before `localStorage.clear()`, so the test uses happy-dom's storage rather than Node's built-in one.

- [ ] **Step 3: Configure coverage**

- `provider: "v8"`
- `include: ["app/utils/**", "app/composables/**", "app/stores/**"]`
- `thresholds: { lines: 80, functions: 80, branches: 75, statements: 80 }`

Components are covered by end-to-end tests, not by these thresholds.

- [ ] **Step 4: Run and fix any shortfall**

Run: `pnpm test:coverage`
Expected: PASS. If a threshold fails, add unit tests for the untested pure utils named in the findings (`postDate.ts`, `resumeDate.ts`, `slug.ts`) until it passes.

- [ ] **Step 5: Commit**

```bash
git commit -am "test: add coverage thresholds and fix theme tests on Node 25+"
```

### Task 8: End-to-end tests against the built site, with accessibility checks

**Files:**
- Modify: `tests/e2e/playwright.config.ts`
- Modify: `package.json` (dev dependencies `@axe-core/playwright` and `serve`)
- Create: `tests/e2e/a11y.spec.ts`
- Modify: `tests/e2e/*.spec.ts` (replace `waitForLoadState("networkidle")`)
- Create: `app/plugins/hydrated.client.ts`
- Modify: `.github/workflows/ci.yml` (the `e2e` job needs `build`, downloads `static-output`, caches `~/.cache/ms-playwright` keyed on the Playwright version, and uploads `test-results/` with `if: failure()`)

**Interfaces:**
- Produces: `html[data-hydrated]`, set by the plugin on `app:mounted`. Every end-to-end test waits on it instead of on `networkidle`.

- [ ] **Step 1: Change the Playwright config**

- `webServer.command: "pnpm exec serve .output/public -l 3000"`. In CI the job runs after `pnpm generate`, or after downloading the artifact. Locally, run `pnpm generate` first.
- `retries: process.env.CI ? 2 : 0`
- `forbidOnly: !!process.env.CI`
- `reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list"`

- [ ] **Step 2: Add the hydration marker**

Create the plugin, and replace every `waitForLoadState("networkidle")` with `await expect(page.locator("html[data-hydrated]")).toBeAttached()`.

- [ ] **Step 3: Write the accessibility spec**

For each of `/`, `/about`, `/work`, `/work/01-jump`, `/writing`, `/resume` and `/contact`, and in both colour modes (set by `localStorage ds-theme` before navigation): run `new AxeBuilder({ page }).withTags(["wcag2a","wcag2aa","wcag21aa","wcag22aa"]).analyze()`, and expect zero violations of `serious` or `critical` impact.

- [ ] **Step 4: Run, fix what it reports, then commit**

Run: `pnpm generate && pnpm test:e2e`
- Fix the violations in this phase's scope.
- For violations whose fix is Phase 4 work (command palette combobox, heading anchors), exclude that rule only on that page, with a comment naming the findings item number.

Expected: PASS.

```bash
git commit -am "test: run e2e against the built site with axe checks"
```

### Task 9: Harden the CI workflow and fix the bundle budget

**Files:**
- Modify: `.github/workflows/ci.yml`
- Create: `.github/dependabot.yml`
- Create: `scripts/check-route-budget.mjs`
- Modify: `lighthouserc.json` (add `/work`, `/work/01-jump` and `/does-not-exist`)

**Interfaces:**
- Produces: `node scripts/check-route-budget.mjs <htmlFile> <budgetBytes>`. It sums the gzip size of every `<link rel="modulepreload">` and `<script type="module" src>` in that file. Exit 0 within the budget, 1 over it, 2 on a usage error. It prints `route JS: <n> bytes gzip (budget <b>)`.

- [ ] **Step 1: Test the budget script**

Run `node scripts/check-route-budget.mjs .output/public/index.html 1`.
Expected: exit 1. Then run it with `122880`; expected exit 0, with a number near 99 KB.

- [ ] **Step 2: Update the workflow**

- Replace the `du` step with `node scripts/check-route-budget.mjs .output/public/index.html 122880`.
- Add top-level `permissions: { contents: read }`.
- Pin every `uses:` to a full commit SHA with a `# vX` comment.
- Change the Lighthouse step to `pnpm exec lhci autorun`, with `@lhci/cli` pinned in dev dependencies.

- [ ] **Step 3: Add Dependabot**

Weekly updates for the `npm` and `github-actions` ecosystems.

- [ ] **Step 4: Validate and commit**

Run: `actionlint` if available, otherwise push the branch and confirm the workflow parses.

```bash
git commit -am "ci: pin actions, least-privilege token, route JS budget, dependabot"
```

### Task 10: Upgrade dependencies and remove unused ones

**Files:**
- Modify: `package.json`, `pnpm-lock.yaml`, `.nuxtrc` (commit the stamp `@nuxt/test-utils` writes)

- [ ] **Step 1: Remove unused packages**

Run: `pnpm remove motion-v @vueuse/core @fontsource/jetbrains-mono @fontsource/space-grotesk`
Then confirm nothing imports them: `grep -rn "motion-v\|@vueuse\|@fontsource" app nuxt.config.ts` returns nothing.

- [ ] **Step 2: Upgrade the framework**

Run: `pnpm up nuxt @nuxt/content @nuxt/test-utils vite --latest`
Then run `pnpm audit --prod --audit-level=critical`.
Expected: no critical findings. Add `pnpm.overrides` only for whatever remains.

- [ ] **Step 3: Run the full suite**

Run: `pnpm typecheck && pnpm lint && pnpm test:coverage && pnpm generate && pnpm test:e2e`
Expected: all pass.

- [ ] **Step 4: Commit**

```bash
git commit -am "chore: upgrade nuxt and content, drop unused dependencies"
```

---

## Phase 3: data and correctness

### Task 11: Shared content index

**Files:**
- Create: `app/utils/contentIndex.ts`
- Create: `app/composables/useContentIndex.ts`
- Modify: `app/utils/resumeDispatcher.ts` (extend `ProjectRef` and `ResumePostRef`; the `ProjectPreview` and `PostPreview` outputs pass the record, not the slug)
- Modify: `app/components/resume/outputs/ProjectPreview.vue`, `app/components/resume/outputs/PostPreview.vue` (props replace queries)
- Modify: `app/components/layout/TheCommandPalette.vue:28-33`, `app/components/resume/ResumeTerminal.vue:29-53`, `app/error.vue:11-16`, `app/pages/work/[slug].vue:22-24`, `app/pages/writing/[slug].vue:26-28`
- Test: `tests/unit/contentIndex.test.ts`, `tests/unit/resumeDispatcher.test.ts`, `tests/e2e/resume.spec.ts`

**Interfaces:**
- Produces:
  - In `app/utils/contentIndex.ts`:
    - `toProjectRef(row: { stem: string; title: string; year: number; role: string; stack: string[]; summary: string }): ProjectRef` (slug is `stem` minus `work/`)
    - `toPostRef(row: { stem: string; title: string; date: string; excerpt: string | null; tags: string[] }): ResumePostRef` (slug is `stem` minus `writing/`)
  - `ProjectRef` gains `role: string`. `ResumePostRef` gains `tags: string[]`.
  - `useContentIndex(): { projects: ComputedRef<ProjectRef[]>; posts: ComputedRef<ResumePostRef[]> }`. It uses one `useAsyncData("content-index", ...)` that runs both queries with `.select(...)` limited to the fields above. Projects are ordered by `year DESC`; posts by `date DESC` with `draft = false`.
  - The dispatcher returns `{ kind: "component", name: "ProjectPreview", props: { project: ProjectRef } }` and `{ ..., name: "PostPreview", props: { post: ResumePostRef } }`.

- [ ] **Step 1: Write the failing unit tests**

- `toProjectRef({ stem: "work/01-jump", title: "Jump", year: 2023, role: "Lead", stack: ["Vue"], summary: "s" })` returns `{ slug: "01-jump", title: "Jump", year: 2023, role: "Lead", stack: ["Vue"], summary: "s" }`.
- `toPostRef` strips the `writing/` prefix and keeps `tags`.
- In `resumeDispatcher.test.ts`, `cat projects/01-jump.md` returns `props.project.slug === "01-jump"`.

- [ ] **Step 2: Write the failing end-to-end test**

```ts
test("cat projects/<slug>.md does not download the SQLite engine", async ({ page }) => {
  const wasm: string[] = [];
  page.on("request", (r) => { if (/sqlite|\.wasm|sql_dump/.test(r.url())) wasm.push(r.url()); });
  await page.goto("/resume");
  await page.locator("input").fill("cat projects/01-jump.md");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: /read case study/ })).toBeVisible();
  expect(wasm).toEqual([]);
});
```

- [ ] **Step 3: Run the tests and confirm they fail**

Run: `pnpm vitest run tests/unit/contentIndex.test.ts tests/unit/resumeDispatcher.test.ts`, then `pnpm generate && pnpm test:e2e -- resume.spec.ts`.

- [ ] **Step 4: Implement**

- Implement the utils and the composable.
- Switch the five consumers to `useContentIndex()`.
- Change the preview components to render from the `project` and `post` props.
- Remove the old per-component `useAsyncData` keys (`palette-*`, `terminal-*`, `error-*`, `all-work-for-nav`, `all-writing-for-nav`).
- `writing/[slug].vue` builds its siblings from `posts`.

- [ ] **Step 5: Run the tests again, and measure**

Expected: all PASS. Then check that `.output/public/contact/_payload.json` is under 6,000 bytes (it was 15,165).

- [ ] **Step 6: Commit**

```bash
git commit -am "perf: share one lightweight content index and stop terminal previews loading SQLite"
```

### Task 12: Hydration and storage fixes

**Files:**
- Create: `app/plugins/motion.client.ts` (calls `useMotionStore().init()`)
- Modify: `app/components/layout/AppLayout.vue:13-14` (remove the setup-time `init`)
- Modify: `app/stores/motion.ts` (`init` is idempotent: a module-level flag stops a second listener)
- Modify: `app/stores/theme.ts` (wrap every `localStorage` call in `try`/`catch`)
- Modify: `nuxt.config.ts:35-40` (the head script mirrors `init()`: use the stored value, else `prefers-color-scheme: light`)
- Modify: `app/components/layout/TheFooter.vue`, `app/components/resume/ResumePrintView.vue` (compute the year and `today()` in `onMounted`; the server-rendered fallback is the build year or date)
- Test: `tests/unit/theme.test.ts`, `tests/unit/motion.test.ts`

- [ ] **Step 1: Write the failing tests**

- `theme store survives storage that throws`:
  - `vi.stubGlobal("localStorage", { getItem: () => { throw new Error("blocked") }, setItem: () => { throw new Error("blocked") }, clear() {} })`
  - `init()` doesn't throw and leaves `mode === "dark"`.
  - `toggle()` doesn't throw, gives `mode === "light"`, and sets `data-theme="light"`.
- `motion init registers one listener when called twice`: stub `matchMedia` with a spy on `addEventListener`, call `init()` twice, and expect one call.

- [ ] **Step 2: Run them and confirm they fail**

Run: `pnpm vitest run tests/unit/theme.test.ts tests/unit/motion.test.ts`

- [ ] **Step 3: Implement the changes in the files listed**

- [ ] **Step 4: Run them and confirm they pass**

Then check by hand: in Chrome DevTools, emulate `prefers-color-scheme: light` and `prefers-reduced-motion: reduce`, load `/` with storage cleared, and confirm there's no dark flash and no hydration warning in the console.

- [ ] **Step 5: Commit**

```bash
git commit -am "fix: client-only motion init, safe storage, no first-visit theme flash"
```

### Task 13: Correctness bugs

**Files:**
- Modify: `app/error.vue` (each link clears the error and goes to its own path)
- Modify: `app/pages/writing/[slug].vue:19-21` (`.where("draft", "=", false)`)
- Modify: `app/composables/useArrowNav.ts:4-14` (ignore modified keys and dialog targets)
- Modify: `app/composables/useTyping.ts` (`onScopeDispose(stop)` when inside a scope)
- Modify: `app/components/landing/HeroTerminal.vue` (track every `setTimeout` in `glitchTimers` and clear them on unmount)
- Modify: `app/components/resume/ResumeTerminal.vue:85-160` (a `cancelled` flag set in `onBeforeUnmount`; `typeInto` and `runIntro` return early when it's set)
- Modify: `app/components/landing/YearsCounter.vue` (cancel the animation frame on unmount)
- Test: `tests/unit/useArrowNav.test.ts`, `tests/unit/useTyping.test.ts`, `tests/e2e/smoke.spec.ts`

**Interfaces:**
- Produces: in `error.vue`, `function go(path: string): void` calls `clearError({ redirect: path })`. Every link uses `@click.prevent="go(<its path>)"`.

- [ ] **Step 1: Write the failing tests**

- `useArrowNav`: `ignores k with metaKey`, `ignores k with ctrlKey`, `ignores ArrowLeft with altKey`. Dispatch each, and expect the `prev` spy not to be called.
- `useArrowNav`: `ignores keys inside a dialog`. Make the target a `div` inside `[role=dialog]`, and expect the handlers not to be called.
- `useTyping`: `stops when its effect scope is disposed`. Inside `effectScope().run(...)`, call `start()`, then `scope.stop()`, advance timers 500ms, and expect `displayed` unchanged since the stop.
- End-to-end: `404 suggestion link goes to the suggestion`. Visit `/wrk`, click the "did you mean" link, and expect the URL to end with `/work`.
- End-to-end: `draft post URL is a 404`. Visit `/writing/2026-03-12-first-post`, now a draft after Task 3, and expect the "No such file or directory" text.

- [ ] **Step 2: Run them and confirm they fail**

Run: `pnpm vitest run tests/unit/useArrowNav.test.ts tests/unit/useTyping.test.ts && pnpm generate && pnpm test:e2e -- smoke.spec.ts`

- [ ] **Step 3: Implement the changes in the files listed**

- `useArrowNav` returns early on `e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || target?.closest("[role=dialog]")`.
- `useTyping` calls `onScopeDispose(stop)` only when `getCurrentScope()` is defined.

- [ ] **Step 4: Run the tests, confirm they pass, then commit**

```bash
git commit -am "fix: error links, draft URLs, modifier-key nav and timer cleanup"
```

### Task 14: Move inline colours into tokens

**Files:**
- Modify: `app/assets/css/tokens.css`. Add tokens:
  - `--scanline: rgba(34, 197, 94, 0.08)` (dark) and `rgba(21, 128, 61, 0.06)` (light)
  - `--print-ink: #111`, `--print-paper: #fff`, `--print-muted: #333`, `--print-faint: #666`, defined once in `:root`
- Modify: `app/components/primitives/ProjectCard.vue:56-76` (use `var(--scanline)`; the light override comes from the token, so delete the duplicated block)
- Modify: `app/components/resume/ResumePrintView.vue:75-107` (use the `--print-*` tokens)
- Create: `tests/unit/noInlineColours.test.ts`

- [ ] **Step 1: Write the failing guard test**

It walks `app/**/*.vue` like Task 1's test, and expects no file to match `/rgba?\(\s*\d|#[0-9a-fA-F]{3,8}\b/`.

- [ ] **Step 2: Run it and confirm it fails**

Expected: it lists `ProjectCard.vue` and `ResumePrintView.vue`.

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run it, confirm it passes, then check by eye**

Print-preview `/resume` in Chrome, and hover a project card in both modes, to confirm nothing changed visually.

- [ ] **Step 5: Commit**

```bash
git commit -am "refactor: move scanline and print colours into tokens"
```

---

## Done when

- `pnpm typecheck`, `pnpm lint`, `pnpm test:coverage`, `pnpm generate` and `pnpm test:e2e` all pass on Node 24, and the unit tests also pass on Node 26.
- CI is green on the PR for `fix/foundation-phases-1-3`.
- The manual checks in Tasks 5, 12 and 14 are done.
- Findings item 5 (employer-internal content) is still open and tracked separately.
