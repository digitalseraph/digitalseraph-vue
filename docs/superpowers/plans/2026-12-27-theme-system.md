# Theme System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the machinery for switchable site themes: a registry, a site default read from `content/site.yml`, a visitor choice stored in the browser, a pre-hydration switch with a failsafe, themed page views, and a theme picker. Move today's look into the `default` theme with no visual change.

**Architecture:**
- Each theme supplies page-level views: `layout`, `home`, `workIndex`, `workDetail`, `writingIndex`, `post`, `about`, `contact`, `resume` and `error`.
- Pages keep routing, data loading, 404 handling and SEO, then render `<ThemedView name="…">`. That resolves the active theme's view as an async component, falling back to `default`.
- The build prerenders every page in the site-default theme.
- For a visitor whose stored theme differs, a head script hides the app root. A client plugin preloads that theme's views, swaps the active theme, then un-hides the root. A 1.5 s failsafe guarantees the page is never left hidden.

**Tech Stack:** Nuxt 4.7, Vue 3.5, Pinia 3, Tailwind v4, @nuxt/content 3.17, Vitest 4 + happy-dom, Playwright, `yaml` (new dev dependency, build-time only).

**Spec:** `docs/superpowers/specs/2026-12-27-admin-and-themes-design.md`, sections 4 and 7, plus section 6.3 for the `site` collection schema.

**Scope:**
- This is stage 2a. The Living type theme (stage 2b) and the Departures board theme (stage 2c) get their own plans after this one lands.
- Each of those is designed and built with the taste-skill (`taste-skill:design-taste-frontend`) and the frontend-design skill, as David requires for every theme.
- In this plan, `living-type` and `departures-board` are registered ids with no views yet. They fall back to `default` views until their plans fill them in.

## Global Constraints

- Theme ids: `default`, `living-type`, `departures-board`. Labels: "Default", "Living type", "Departures board".
- Visitor choice key: `ds-theme-name` in `localStorage`. Light/dark key stays `ds-theme`.
- "Use site default" removes `ds-theme-name`. Every storage access is wrapped in `try`/`catch`.
- Site default: `theme` in `content/site.yml`, validated against the theme ids at build time. An invalid value fails the build.
- Hidden-period mechanics:
  - `html.theme-pending` hides `#__nuxt` with `visibility: hidden`, never `display: none`.
  - Only script adds it.
  - It is removed within 1.5 s in the worst case.
- The default theme renders with no layout shift and no `theme-pending` ever set.
- Terminal components (typing hero, `$` kickers, scanlines, grid backdrop, résumé shell) are reachable only through `app/themes/default/`.
- UI added here (the picker) follows the taste-skill motion layer:
  - hover 150 ms in, 120 ms out
  - press 90 ms at `translateY(1px) scale(.985)`
  - focus is a 2px accent ring with 2px offset, never animated
  - no overshoot easing
  - reduced motion shows final states
- Colours and type only through tokens. WCAG 2.2 AA.
- Conventional Commits, no AI attribution trailers.
- Gates for every task: `pnpm typecheck`, `pnpm lint`, `pnpm test:coverage`, `pnpm generate`, `E2E_PORT=3100 pnpm test:e2e` (port 3000 is held by an unrelated process locally) and `node scripts/check-route-budget.mjs .output/public/index.html 122880`.

## Review Focus

1. **Stored theme id that no longer exists** (a renamed or removed theme, or a hand-edited value): the visitor gets the site default, no hidden period, and the stale key is ignored. Tested in Tasks 1 and 3.
2. **A theme chunk that fails to load** (offline, or a deploy swapped the hashes mid-visit): the page un-hides within 1.5 s and shows the default theme. Tested in Tasks 3 and 5.
3. **Storage blocked:** the picker still switches themes for the session and nothing throws. Tested in Task 4.
4. **Switching theme while on a deep page** (`/work/01-jump`): the same page re-renders in the new theme without a reload, and the URL and scroll position stay. Tested in Task 8.
5. **No JavaScript:** the site-default theme renders fully and nothing is hidden. Tested in Task 3.

---

### Task 1: Theme ids and resolution

**Files:**
- Create: `app/themes/ids.ts`
- Test: `tests/unit/themeIds.test.ts`

**Interfaces:**
- Produces, in `app/themes/ids.ts`. The module is pure TS with no Vue imports, so `content.config.ts` and `nuxt.config.ts` can import it.
  - `export const THEME_IDS = ["default", "living-type", "departures-board"] as const`
  - `export type ThemeId = (typeof THEME_IDS)[number]`
  - `export const THEME_LABELS: Record<ThemeId, string>`
  - `export function isThemeId(value: unknown): value is ThemeId`
  - `export function resolveActiveTheme(stored: string | null, site: ThemeId): ThemeId` returns `stored` when it is a valid id, otherwise `site`.

- [ ] **Step 1: Write the failing tests**
  - `isThemeId("living-type") === true`
  - `isThemeId("Living type") === false`
  - `isThemeId(null) === false`
  - `resolveActiveTheme("departures-board", "default") === "departures-board"`
  - `resolveActiveTheme(null, "living-type") === "living-type"`
  - `resolveActiveTheme("retired-theme", "default") === "default"`
  - `THEME_LABELS` keys equal `THEME_IDS`

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `pnpm vitest run tests/unit/themeIds.test.ts`

- [ ] **Step 3: Implement `app/themes/ids.ts`**

- [ ] **Step 4: Run the tests, confirm they pass, then commit**

```bash
git add app/themes/ids.ts tests/unit/themeIds.test.ts
git commit -m "feat: add theme ids and active-theme resolution"
```

### Task 2: Site settings and the build-time default

**Files:**
- Create: `content/site.yml`
- Create: `app/themes/siteSettings.ts`
- Modify: `content.config.ts` (add the `site` data collection)
- Modify: `nuxt.config.ts` (read the site theme, set `runtimeConfig.public.siteTheme` and `app.head.htmlAttrs`)
- Modify: `package.json` (dev dependency `yaml`)
- Test: `tests/unit/siteSettings.test.ts`

**Interfaces:**
- Consumes: `THEME_IDS`, `ThemeId` and `isThemeId` from Task 1.
- Produces:
  - `content/site.yml`:
    ```yaml
    theme: default
    board:
      name: DAVID MILLER
      title: SENIOR SOFTWARE ENGINEER
      status: "NEXT STOP: SENIOR OR STAFF ROLE"
    ```
  - `site` collection: `type: "data"`, `source: "site.yml"`, schema `z.object({ theme: z.enum(THEME_IDS).default("default"), board: z.object({ name: z.string(), title: z.string(), status: z.string() }) })`.
  - `export function readSiteTheme(yamlText: string): ThemeId` in `app/themes/siteSettings.ts`:
    - returns `"default"` when `theme` is absent
    - throws `Error("content/site.yml: theme \"<value>\" is not one of default, living-type, departures-board")` when it is invalid
  - `runtimeConfig.public.siteTheme: ThemeId`.
  - `<html data-site-theme="<id>" data-theme-name="<id>">` on every prerendered page.

- [ ] **Step 1: Write the failing tests**
  - `readSiteTheme("theme: living-type\n") === "living-type"`
  - `readSiteTheme("board:\n  name: x\n") === "default"`
  - `readSiteTheme("theme: neon\n")` throws with the exact message above, with `neon` in it.
  - The real `content/site.yml` parses with `readSiteTheme`. Read it with `readFileSync`.

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `pnpm vitest run tests/unit/siteSettings.test.ts`

- [ ] **Step 3: Implement**
  - Add `yaml` with `pnpm add -D yaml --config.confirm-modules-purge=false --store-dir /media/Win1Tb/.pnpm-store/v10`.
  - In `nuxt.config.ts`, call `readSiteTheme(readFileSync("content/site.yml", "utf8"))` once at config load, and use the result for both `runtimeConfig.public.siteTheme` and the two `htmlAttrs`.

- [ ] **Step 4: Verify**
  - Run the tests: they pass.
  - Run `pnpm generate`, then `grep -o 'data-site-theme="default"' .output/public/index.html`: one match.
  - Temporarily set `theme: neon` and run `pnpm generate`: it fails with the message above. Revert.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat: read the site default theme from content/site.yml"
```

### Task 3: Pre-hydration head script, hidden period and CSP

**Files:**
- Create: `app/themes/headScript.ts`
- Modify: `nuxt.config.ts` (replace today's inline theme script with `HEAD_SCRIPT`)
- Modify: `app/assets/css/main.css` (the pending rule)
- Modify: `public/_headers` (add `Content-Security-Policy-Report-Only` on `/*`)
- Test: `tests/unit/headScript.test.ts`, `tests/unit/platformConfig.test.ts`, `tests/e2e/themeSwitch.spec.ts` (new)

**Interfaces:**
- Produces, in `app/themes/headScript.ts`:
  - `export const THEME_NAME_STORAGE_KEY = "ds-theme-name"`
  - `export const THEME_PENDING_CLASS = "theme-pending"`
  - `export const THEME_FAILSAFE_MS = 1500`
  - `export const HEAD_SCRIPT: string`. It is a constant string with no build-time interpolation, so its hash is stable. It is an IIFE in `try`/`catch` that:
    1. Keeps today's light/dark behaviour exactly: stored `ds-theme`, else `prefers-color-scheme: light`, sets `data-theme="light"`.
    2. Reads `ds-theme-name`. If it is one of the three ids and differs from `document.documentElement.dataset.siteTheme`, it adds `theme-pending` to `<html>` and schedules its removal after 1500 ms.
- CSS in `main.css`: `html.theme-pending #__nuxt { visibility: hidden; }`.
- `_headers` `/*` adds `Content-Security-Policy-Report-Only: default-src 'self'; script-src 'self' '<sha256 of HEAD_SCRIPT>'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`. The hash is base64 of SHA-256 over the exact `HEAD_SCRIPT` string, written as `'sha256-…'`.

- [ ] **Step 1: Write the failing unit tests**

In `headScript.test.ts`, each case sets up `document.documentElement` attributes and a stubbed `localStorage` and `matchMedia`, then runs `new Function(HEAD_SCRIPT)()`:
- stored `ds-theme-name` equals site → no `theme-pending`
- stored `living-type`, site `default` → `theme-pending` present. After `vi.advanceTimersByTime(1500)` it's absent.
- stored `retired-theme` → no `theme-pending`
- `localStorage.getItem` throws → no throw, no `theme-pending`
- stored `ds-theme` `light` → `data-theme="light"`
- no stored mode and `matchMedia` light → `data-theme="light"`

In `platformConfig.test.ts`, assert `_headers` contains `'sha256-${createHash("sha256").update(HEAD_SCRIPT).digest("base64")}'`.

- [ ] **Step 2: Write the failing end-to-end tests in `themeSwitch.spec.ts`**
  - `default visitor never sees theme-pending`: on `/`, `html` never has the class. Check at `DOMContentLoaded` through an init script, and again after `data-hydrated`.
  - `failsafe un-hides when the theme cannot load`:
    - Set `ds-theme-name=living-type` with `addInitScript`.
    - `page.route("**/_nuxt/**", r => r.abort())`.
    - `goto("/")`.
    - Expect `html` to have `theme-pending`, then not to have it within 2000 ms.
    - Expect `#__nuxt` to be visible.
  - `no JavaScript shows the site default`: `browser.newContext({ javaScriptEnabled: false })`, `goto("/")`, expect the hero heading visible and no `theme-pending`.

- [ ] **Step 3: Run the tests and confirm they fail**

Run: `pnpm vitest run tests/unit/headScript.test.ts tests/unit/platformConfig.test.ts`, then `pnpm generate && E2E_PORT=3100 pnpm test:e2e -- themeSwitch.spec.ts`.

- [ ] **Step 4: Implement the script, the CSS rule, the `nuxt.config.ts` wiring and the `_headers` CSP line**

- [ ] **Step 5: Run the tests and the full e2e suite, confirm they pass, then commit**

```bash
git commit -am "feat: pre-hydration theme switch with failsafe and report-only CSP"
```

### Task 4: Theme store: chosen and active theme

**Files:**
- Modify: `app/stores/theme.ts`
- Test: `tests/unit/theme.test.ts`

**Interfaces:**
- Consumes:
  - `ThemeId`, `isThemeId` and `resolveActiveTheme` from Task 1
  - `THEME_NAME_STORAGE_KEY` from Task 3
  - `useRuntimeConfig().public.siteTheme` from Task 2
- Produces, as new state on `useThemeStore`:
  - `siteTheme: ThemeId`
  - `chosen: ThemeId | null`
  - `active: ThemeId`
- Produces, as new actions:
  - `initName(siteTheme: ThemeId): void`. Sets `siteTheme` and `active = siteTheme`, and reads storage into `chosen` (invalid becomes `null`). It does **not** change `active` beyond the site theme, so hydration matches the SSR output.
  - `setTheme(id: ThemeId | null): void`. Persists (or removes, when `null`), sets `chosen`, sets `active = id ?? siteTheme`, and writes `data-theme-name` on `<html>`.
  - `activate(id: ThemeId): void`. Sets `active` and `data-theme-name` without persisting. The plugin uses it.
- Produces, as a getter: `target: ThemeId`, which is `resolveActiveTheme(chosen, siteTheme)`.
- Existing `mode`, `init`, `toggle`, `setMode` and `apply` are unchanged.

- [ ] **Step 1: Write the failing tests**
  - `initName` with stored `living-type` gives `chosen === "living-type"`, `active === "default"` and `target === "living-type"`.
  - `setTheme("departures-board")` persists the key, sets `active`, and sets `data-theme-name="departures-board"`.
  - `setTheme(null)` removes the key, sets `active === siteTheme`, and sets `chosen === null`.
  - Storage that throws: `setTheme("living-type")` doesn't throw, and `active === "living-type"`.
  - `activate` doesn't write storage.

- [ ] **Step 2: Run the tests and confirm they fail**

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run the tests, confirm they pass, then commit**

```bash
git commit -am "feat: track chosen and active site theme in the theme store"
```

### Task 5: View registry, `ThemedView` and the switch plugin

**Files:**
- Create: `app/themes/registry.ts`
- Create: `app/components/ThemedView.vue`
- Create: `app/plugins/theme.client.ts`
- Test: `tests/unit/themeRegistry.test.ts`, `tests/component/ThemedView.test.ts`

**Interfaces:**
- Consumes: Tasks 1, 3 and 4.
- Produces, in `app/themes/registry.ts`:
  - `export const VIEW_NAMES = ["layout","home","workIndex","workDetail","writingIndex","post","about","contact","resume","error"] as const`
  - `export type ViewName = (typeof VIEW_NAMES)[number]`
  - `export type ViewLoader = () => Promise<{ default: Component }>`
  - `export const THEME_VIEWS: Record<ThemeId, Partial<Record<ViewName, ViewLoader>>>`. `default` is filled in Task 6. `living-type` and `departures-board` are `{}` in this plan.
  - `export function viewLoader(theme: ThemeId, view: ViewName): ViewLoader` returns the theme's loader, otherwise `default`'s.
  - `export async function preloadTheme(theme: ThemeId, timeoutMs = THEME_FAILSAFE_MS): Promise<boolean>` resolves `true` when every loader the theme defines has resolved within the timeout. It resolves `false` on timeout or a rejected loader, and never rejects.
- Produces, in `app/components/ThemedView.vue`: props `{ name: ViewName }`, with every other attribute and every slot passed through. It renders `defineAsyncComponent(viewLoader(store.active, name))`, memoised per `theme:view`.
- Produces, in `app/plugins/theme.client.ts`:
  - Calls `store.initName(useRuntimeConfig().public.siteTheme)` at plugin setup.
  - On `app:mounted`:
    1. If `store.target !== store.siteTheme`, `ok = await preloadTheme(store.target)`.
    2. If ok, `store.activate(store.target)`, then `await nextTick()`.
    3. In every case, remove `theme-pending` from `<html>`.

- [ ] **Step 1: Write the failing tests**
  - `viewLoader("living-type","home") === viewLoader("default","home")` while `living-type` has no views.
  - `preloadTheme` with a stub registry: resolves `true` when its loaders resolve; `false` after the timeout when a loader hangs (fake timers); `false` when a loader rejects.
  - `ThemedView` renders the default `home` stub. After `store.activate("living-type")` with a stub `living-type` home loader registered, it renders that stub.

- [ ] **Step 2: Run the tests and confirm they fail**

- [ ] **Step 3: Implement**
  - Register stubs in tests through a test-only override: `export function __setThemeViewsForTest(views)`, guarded by `import.meta.env.TEST`.
  - Don't export a mutable `THEME_VIEWS` for production use.

- [ ] **Step 4: Run the tests, confirm they pass, then commit**

```bash
git commit -am "feat: theme view registry, ThemedView and client theme switch"
```

### Task 6: Move today's look into the `default` theme

**Files:**
- Create: `app/themes/default/views/LayoutView.vue`, holding today's `AppLayout` template: skip link, nav bar, scroll rail, main slot, footer, command palette.
- Create: `app/themes/default/views/HomeView.vue`, `WorkIndexView.vue`, `WorkDetailView.vue`, `WritingIndexView.vue`, `PostView.vue`, `AboutView.vue`, `ContactView.vue`, `ResumeView.vue` and `ErrorView.vue`. Each holds its page's current template and presentational script.
- Modify: `app/app.vue` (`<ThemedView name="layout"><NuxtPage /></ThemedView>`)
- Modify: every file in `app/pages/` and `app/error.vue`
- Modify: `app/themes/registry.ts` (fill `THEME_VIEWS.default`)
- Delete: `app/components/layout/AppLayout.vue`, whose content moves to `LayoutView`
- Modify: `CLAUDE.md` ("When adding a new page", and the motion convention)
- Test: `tests/unit/themeBoundaries.test.ts`; the existing end-to-end suite must pass unchanged

**Interfaces:**
- Consumes: `ThemedView` and the registry from Task 5.
- Produces the view prop contracts later theme plans implement:
  - `layout`: default slot
  - `home`: no props
  - `workIndex`: no props
  - `workDetail`: `{ project }`, the record page `/work/[slug]` already loads
  - `writingIndex`: no props
  - `post`: `{ post }`
  - `about`: `{ about }`
  - `contact`: no props
  - `resume`: no props
  - `error`: `{ error }`, as `error.vue` receives it
- Pages keep `useSeoMeta`/`useHead`, route params, record loading and the 404 `createError`, and render only `<ThemedView name="…" v-bind="props" />`.
- Views fetch their own list data through the existing composables (`useContentIndex`, `useResume`, `queryCollection`) as today's components do.

- [ ] **Step 1: Write the failing boundary test**

`themeBoundaries.test.ts` walks `app/pages/**/*.vue`, `app/app.vue` and `app/error.vue`, and expects:
- none imports from `~/components/landing/`, `~/components/resume/`, `~/components/layout/`, `~/components/primitives/`, `~/components/work/` or `~/components/writing/`. Those are reachable only from `app/themes/default/`.
- Nuxt auto-imports components, so the test also checks each file's `<template>`: its only PascalCase tags are `ThemedView` and `NuxtPage`.

- [ ] **Step 2: Run it and confirm it fails**

- [ ] **Step 3: Move each template into its view**
  - Wire each page and the registry.
  - Move the light/dark `theme.init()` call and the theme-toggle markup with the nav bar unchanged.
  - Make no visual or behavioural change.

- [ ] **Step 4: Verify parity**
  - The boundary test passes.
  - The full end-to-end suite passes unchanged, including axe.
  - The route JS budget passes.
  - Playwright screenshots of `/`, `/work/01-jump`, `/resume` and `/about` at 1440px match the pre-change screenshots within `maxDiffPixelRatio: 0.01`. Capture baselines from `master` first, into a gitignored folder.

- [ ] **Step 5: Update `CLAUDE.md`**
  - "When adding a new page": add the page's view to every theme in `app/themes/<id>/views/` and register it in `app/themes/registry.ts`.
  - Motion convention: the default theme keeps `useParallax`, `useReveal` and `useTyping`. Other themes use the shared motion layer their own plan defines. All motion respects `prefers-reduced-motion`.

- [ ] **Step 6: Commit**

You may split this into 2-3 commits: views, pages, docs.

```bash
git commit -am "refactor: render pages through themed views; move the terminal look into the default theme"
```

### Task 7: Theme picker, palette entries and terminal command

**Files:**
- Create: `app/composables/useThemePicker.ts`
- Create: `app/themes/default/components/ThemePicker.vue`
- Modify: `app/themes/default/views/LayoutView.vue` and the default nav and mobile nav markup (picker beside the light/dark toggle)
- Modify: `app/components/layout/TheCommandPalette.vue` (theme entries)
- Modify: `app/utils/resumeDispatcher.ts`, `app/components/resume/ResumeTerminal.vue` and `app/components/resume/outputs/HelpBlock.vue`
- Test: `tests/unit/useThemePicker.test.ts`, `tests/unit/resumeDispatcher.test.ts`, `tests/component/ThemePicker.test.ts`

**Interfaces:**
- Consumes: the store from Task 4, and `THEME_IDS` and `THEME_LABELS` from Task 1.
- Produces `useThemePicker()`, which returns:
  - `options: ComputedRef<Array<{ id: ThemeId | null; label: string; selected: boolean }>>`. The three themes come first, then `{ id: null, label: "Use site default" }`. `selected` reflects `store.chosen`.
  - `choose(id: ThemeId | null): void` calls `store.setTheme(id)`.
- `ThemePicker.vue` follows the menu-button pattern:
  - a `<button aria-haspopup="menu" aria-expanded>` labelled "Theme"
  - a `role="menu"` list of `role="menuitemradio"` with `aria-checked`
  - Enter and Space open it; ArrowUp/ArrowDown move; Home/End jump; Enter and Space choose; Escape closes and returns focus to the button.
  - It is styled with default-theme tokens and the Global Constraints motion rules.
- Palette entries are `{ label: "theme: default" | "theme: living type" | "theme: departures board" | "theme: use site default", kind: "action" }`. Picking one calls `choose`.
- Dispatcher:
  - `theme list` returns text listing `default, living-type, departures-board` and the active one.
  - `theme <id>` returns `{ kind: "themeName"; id: ThemeId | null }`, with `null` for `theme site-default`.
  - An unknown name returns `theme: unknown theme '<name>'. try: theme list`.
  - `theme light|dark` is unchanged.
  - `DispatchContext` gains `themeName: ThemeId`.

- [ ] **Step 1: Write the failing tests**
  - Composable: options order and labels; `selected` follows `chosen`; `choose(null)` clears.
  - Dispatcher: the four cases above.
  - Component: keyboard open, arrow, choose and Escape focus return; `aria-checked` on the chosen item.

- [ ] **Step 2: Run them and confirm they fail**

- [ ] **Step 3: Implement**
  - Wire the dispatcher's `themeName` output in `ResumeTerminal.vue` to `store.setTheme`.
  - Add the two new commands to `HelpBlock`.

- [ ] **Step 4: Run the tests, confirm they pass, then commit**

```bash
git commit -am "feat: theme picker, palette theme entries and terminal theme names"
```

### Task 8: End-to-end theme switching

**Files:**
- Modify: `tests/e2e/themeSwitch.spec.ts`
- Modify: `tests/e2e/a11y.spec.ts`

**Interfaces:**
- Consumes everything above. Because `living-type` has no views yet, it renders default views, so tests assert on `data-theme-name`, storage and URL rather than on theme visuals.

- [ ] **Step 1: Write the end-to-end tests**
  - `picker choice persists across reload`:
    - Open the picker by keyboard (Tab to it, Enter), choose "Living type" with the arrows and Enter.
    - Expect `html` to have `data-theme-name="living-type"` and `localStorage["ds-theme-name"] === "living-type"`.
    - Reload. After `data-hydrated` the attribute is still `living-type` and `theme-pending` is absent.
  - `use site default clears the choice`: from a stored `departures-board`, choose "Use site default". The storage key is removed and the attribute is `default`.
  - `switching on a deep page keeps the URL and scroll`:
    - On `/work/01-jump`, scroll to 600px and switch through the palette (`theme: living type`).
    - The URL is unchanged, `scrollY` stays within 50px, and there's no full reload. Assert a `window.__marker` set before the switch still exists.
  - `stored theme that no longer exists is ignored`: `ds-theme-name=retired-theme` gives `default` and no `theme-pending`.
  - a11y: run axe with the picker menu open in the default theme, light and dark, with zero serious or critical violations.

- [ ] **Step 2: Run the full e2e suite, fix only what the tests expose, then commit**

Run: `pnpm generate && E2E_PORT=3100 pnpm test:e2e`

```bash
git commit -am "test: end-to-end theme switching, persistence and fallback"
```

---

## Done when

- All gates pass on Node 24 and Node 26.
- The default theme looks and behaves exactly as before (Task 6 screenshot parity).
- A visitor can choose any registered theme, the choice persists and can be cleared, a broken theme never leaves the page hidden, and there's no hidden period for default visitors.
- The Living type and Departures board plans can each add views under `app/themes/<id>/views/` and tokens scoped by `:root[data-theme-name="<id>"]` without touching pages.
