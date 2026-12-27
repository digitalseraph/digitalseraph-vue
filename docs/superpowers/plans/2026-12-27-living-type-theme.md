# Living type theme implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the `living-type` theme: every page restyled around "the name is the artwork", in light and dark, on the shared motion layer that Departures board will reuse.

**Architecture:**
- The theme fills `THEME_VIEWS["living-type"]` with all ten views under `app/themes/living-type/views/`. Its own components live in `app/themes/living-type/components/`.
- Logic that both themes need (menu button, error suggestions, prev/next siblings, home data) moves out of default views into composables first, so each theme's views are only markup and CSS.
- `app/themes/shared/motion.css` holds the motion tokens and the hover, press, entrance and focus classes from spec section 5. Living type imports it from its `LayoutView`; Departures board will too.
- Living type maps its palette onto the shared semantic tokens (`--canvas`, `--text`, `--accent`, ...), so shared renderers such as `prose.css` and the print résumé follow it.

**Tech Stack:** Nuxt 4.7, Vue 3.5, Pinia 3, Tailwind v4, @nuxt/content 3.17, Vitest 4 + happy-dom, Playwright + axe. Bricolage Grotesque from `@fontsource-variable/bricolage-grotesque@6.0.1` (OFL-1.1), copied once into `public/fonts/`. No new runtime dependency.

**Spec:** `docs/superpowers/specs/2026-12-27-admin-and-themes-design.md`, sections 4 and 5 (5.1 Living type) and 10. Mockup reference (gitignored, may be gone): `.superpowers/brainstorm/1992866-1798374335/content/pro-theme-ten-refined.html`, block `.k`. The values that matter are copied below.

**Design skills (binding, David's instruction):** every task that writes a view, component or CSS loads `taste-skill:design-taste-frontend` and `frontend-design:frontend-design` before writing. Where the taste-skill's marketing-page rules (photographs, one section per screen, dealt heroes) conflict with spec section 5, the spec wins; its motion, hover, copy, focus and accessibility rules apply in full.

## Global Constraints

- **Selectors.** All Living type CSS is scoped under `:root[data-theme-name="living-type"]` (CSS from an async chunk stays loaded after switching away). Dark: `:root[data-theme-name="living-type"]:not([data-theme="light"])`. Light: `:root[data-theme-name="living-type"][data-theme="light"]`. Both outrank default's `:root[data-theme="light"]`.
- **Light palette (spec):** ground `#eceef0`, surface `#f7f8f9`, ink `#1b1c1f`, muted `#5c6066`, line `#cfd3d8`, accent `#8c2232`, on-accent `#ffffff`.
- **Dark palette (designed here, contrast checked):** ground `#17181b`, surface `#202226`, ink `#ececee`, muted `#a2a6ad`, line `#34373d`, accent `#d9737f`, on-accent `#17181b`. Lowest pair is accent on surface at 5.09:1.
- **Shared token mapping:** `--canvas`=ground, `--canvas-raised`=surface, `--line`=line, `--text`=ink, `--text-muted`=muted, `--text-dim`=muted, `--accent`=accent, `--accent-glow`=accent at 30% alpha. `--code-bg` is left alone. Set `color-scheme` to match the mode.
- **Type:** family `"Bricolage Grotesque"`, fallback `system-ui, sans-serif`, for everything. One file: `public/fonts/BricolageGrotesque-latin-opsz-wght.woff2`, copied from the package's `files/bricolage-grotesque-latin-opsz-normal.woff2` (axes opsz 12-96, wght 200-800). `font-display: swap`. Put the OFL text beside it as `public/fonts/BricolageGrotesque-OFL.txt`.
- **Hero name:** weight 800, `font-variation-settings: "opsz" 96`, letter-spacing `-0.045em`, line-height `.9`, size `clamp(3.25rem, 10.5vw, 8rem)`. One line from 640px up; below that, "David" and "Miller" stack on two lines.
- **Motion tokens:** `--m-in: 150ms`, `--m-out: 120ms`, `--m-press: 90ms`, `--m-card-in: 180ms`; `--ease: cubic-bezier(.2,.8,.2,1)`, `--ease-enter: cubic-bezier(.22,1,.36,1)`, `--ease-io: cubic-bezier(.65,0,.35,1)`.
- **Entrance:** h1 lines rise from masks, 700ms, lines 80ms apart. Lead and buttons fade up 12px, 520ms, starting at 430ms and 60ms apart. The oxblood rule is 3px tall and scales in from the left, 700ms at a 300ms delay, `--ease-io`. All done by 1.5 s. It plays once per theme per page load, never on later client navigations.
- **Hover layer**, inside `@media (hover: hover) and (pointer: fine)` only:
  - Buttons step up 1px and press `translateY(1px) scale(.985)`.
  - Linked rows: an oxblood edge slides in from the left and the title shifts 6px.
  - Links draw a 1px underline from the left and leave to the right.
  - Hero letters go to weight 300 and the accent colour, with a 260ms weight transition.
- **No:** `transition: all`, overshoot easing, blur, scroll-triggered reveals, parallax, tilt, rotation, scrambled text, pulsing, or animated width/height/margin (the hero letter weight is the one spec-sanctioned exception).
- **Focus:** `outline: 2px solid var(--accent); outline-offset: 2px`, never transitioned.
- **Reduced motion:** every element renders in its final state. Hover changes colour only.
- **Buttons** are pills (`border-radius: 999px`), at least 44px tall. **Lists over cards:** work and writing are rows, never card grids.
- **Default-only:** no terminal components in this theme. Not used: `TerminalPrompt`, `HeroTerminal`, `ResumeTerminal`, `TheCommandPalette` (with its ⌘K binding), `ScrollRail`, `GridBackdrop`, `useTyping`, `useParallax`, `useReveal`, `useCardTilt`, and no `$`, `~/`, `❯` or blinking-cursor styling. Ruling: the command palette is terminal-styled, so it stays default-only. Theme switching here is through the picker.
- **Copy:**
  - Sentence case.
  - No em dashes.
  - Buttons are a verb and an object ("View résumé", "Email me", "All work").
  - Facts only from `content/` (`resume.yml`, `about.md`, `work/`, `writing/`). The hero lead is the `summary` front matter of `about.md`.
  - No invented copy beyond headings and labels.
- **No inline colours.** Colours only through tokens. `tests/unit/noInlineColours.test.ts` must keep passing.
- **Gates for every task:** `pnpm typecheck`, `pnpm lint` and `pnpm test:unit` stay green. Coverage stays at 80 (branches 75).

## Review Focus

1. **Visitor on Living type in OS dark mode.** Every page is readable in the designed dark palette, with no default green, and axe passes. Pinned by the a11y matrix in Task 8.
2. **Switching theme while on a deep page** (`/work/01-jump`, `/writing/<slug>`). The page re-renders in place with the entrance not replayed on that page, and back/forward still work. Pinned in Task 8's e2e.
3. **Phone width (390px, 320px).** The hero name doesn't overflow, rows don't scroll sideways, the menu is reachable and every tap target is at least 44px. Pinned by the overflow and tap-size e2e in Task 4.
4. **Zero published posts** (production today: only drafts exist). The home writing section is absent, and `/writing` shows "No posts yet." Pinned in Task 4 and Task 6 unit tests.
5. **Keyboard-only visitor.** The skip link comes first, focus rings are visible on rows, pills, links and the range input, and the picker and menu return focus. Pinned in Task 3 and Task 8 e2e.

---

### Task 1: Extract shared logic from default views into composables

No visual change to default. This makes the theme's views markup-only.

**Files:**
- Create: `app/composables/useMenuButton.ts`, `app/composables/useErrorSuggestion.ts`, `app/composables/useSiblings.ts`, `app/composables/useHomeContent.ts`
- Modify: `app/themes/default/components/ThemePicker.vue`, `app/themes/default/views/ErrorView.vue`, `app/themes/default/views/WorkDetailView.vue`, `app/themes/default/views/PostView.vue`, `app/components/landing/FeaturedWork.vue`, `app/components/landing/WritingTeaser.vue`
- Test: `tests/unit/useMenuButton.test.ts`, `tests/unit/useErrorSuggestion.test.ts`, `tests/unit/useSiblings.test.ts`, `tests/unit/useHomeContent.test.ts`

**Interfaces:**
- Produces:
  - `useMenuButton(count: Ref<number> | (() => number))`. Returns `{ open, root, button, itemEls, openMenu(focusIndex?: number), close(returnFocus: boolean), onButtonKey(e), onItemKey(e, index) }`. It carries ThemePicker's current behaviour unchanged: the outside-pointer listener is removed on close and on unmount, and the keys are Arrow, Home, End, Escape and Tab.
  - `useErrorSuggestion()`. Returns `{ suggestion: ComputedRef<Candidate | null>, onLinkClick(e: MouseEvent, to: string) }`. The behaviour moves verbatim from the default `ErrorView`.
  - `useProjectSiblings(project: () => WorkCollectionItem)` and `usePostSiblings(post: () => WritingCollectionItem)`. Each returns `ComputedRef<{ prev: { slug: string; title: string } | null; next: { slug: string; title: string } | null }>` and registers `useArrowNav` the same way the default views do today.
  - `useFeaturedWork()` (key `"featured-work"`) and `useRecentPosts(limit = 3)` (key `"writing-teaser"`). Same queries as `FeaturedWork.vue` and `WritingTeaser.vue` today; each returns a `ComputedRef` of the array, empty while loading.
- Ruling: home data goes in keyed composables, not the page. Both themes then share one query, the same way `useResume` and `useContentIndex` already work. Cost if wrong: moving two queries into `pages/index.vue` later.

- [ ] **Step 1: Write the failing tests.**
  - `useMenuButton`: ArrowDown opens and focuses item 0; ArrowUp on item 0 wraps to the last; Escape closes and refocuses the button; a pointerdown outside closes without refocus; unmount removes the document listener.
  - `useErrorSuggestion`: `/wrk` suggests `/work`; a modified click (`ctrlKey: true`) is not prevented.
  - `useProjectSiblings` / `usePostSiblings`: the middle item has both neighbours, the ends have `null`, and the order matches today's default views (projects newest first: `prev` is the older one).
  - `useHomeContent`: `useRecentPosts` returns `[]` when the query resolves empty.
- [ ] **Step 2: Run** `pnpm test:unit tests/unit/useMenuButton.test.ts tests/unit/useErrorSuggestion.test.ts tests/unit/useSiblings.test.ts tests/unit/useHomeContent.test.ts`. Expected: FAIL, the modules don't exist.
- [ ] **Step 3: Implement the four composables** and switch the default files listed above onto them. Delete the moved code from those files.
- [ ] **Step 4: Run** `pnpm test:unit && pnpm typecheck && pnpm lint`. Expected: all pass, including the existing `useThemePicker`, `useArrowNav` and theme tests.
- [ ] **Step 5: Run** `E2E_PORT=3100 pnpm generate && E2E_PORT=3100 pnpm test:e2e`. Expected: same 63 passed, 1 skipped, so default is unchanged.
- [ ] **Step 6: Commit** `refactor: move menu, error-suggestion, sibling and home-data logic into composables`

### Task 2: Shared motion layer, Living type tokens and font

**Files:**
- Create: `app/themes/shared/motion.css`, `app/composables/useEntrance.ts`, `app/themes/living-type/tokens.css`, `app/themes/living-type/fonts.css`, `public/fonts/BricolageGrotesque-latin-opsz-wght.woff2`, `public/fonts/BricolageGrotesque-OFL.txt`
- Test: `tests/unit/livingTypeTokens.test.ts`, `tests/unit/sharedMotion.test.ts`, `tests/unit/useEntrance.test.ts`

**Interfaces:**
- Produces:
  - Motion classes, all no-ops until a theme uses them:
    - `.m-line` (mask) with a child `.m-line > span` (rises), `.m-up` (fades up), `.m-rule` (scales in from the left)
    - `.m-btn`, `.m-btn--primary`, `.m-btn--secondary`, `.m-link`, `.m-row`
  - Timing comes from inline custom properties: `--d` is the delay in ms; `--m-row-edge` is the colour of the row edge.
  - Entrance classes animate only under an ancestor with `[data-enter]`, so leaving the attribute off renders the final state.
  - `useEntrance(themeId: ThemeId): { enter: Readonly<Ref<boolean>> }`. `enter` is true on the first mount of a page for that theme in this page load, and false afterwards. State is a `useState("entrance-played")` record keyed by theme, set after mount, so the SSR and first-client renders match.
  - The tokens file defines the shared names plus `--lt-ground`, `--lt-surface`, `--lt-ink`, `--lt-muted`, `--lt-line`, `--lt-accent`, `--lt-on-accent`, and the type steps `--lt-step-0` (1rem) through `--lt-step-5`, with `--lt-name` for the hero size.

- [ ] **Step 1: Write the failing tests.**
  - `livingTypeTokens.test.ts` reads `tokens.css`, pulls each palette for both modes, and asserts WCAG contrast ≥ 4.5 for: ink/ground, ink/surface, muted/ground, muted/surface, accent/ground, accent/surface, on-accent/accent. It also asserts that every selector starts with `:root[data-theme-name="living-type"]`.
  - `sharedMotion.test.ts` reads `motion.css` and asserts:
    - no `transition: all` or `transition-property: all`
    - a `prefers-reduced-motion: reduce` block exists
    - every `:hover` rule sits inside `(hover: hover) and (pointer: fine)`
    - `:focus-visible` has no transition
  - `useEntrance.test.ts`: the first call per theme gives `enter` true, then false after mount. A different theme id gives true again.
- [ ] **Step 2: Run** the three tests. Expected: FAIL.
- [ ] **Step 3: Implement.** Copy the font file from the npm package. In scratch: `npm pack @fontsource-variable/bricolage-grotesque@6.0.1`, then extract it.
  - `fonts.css`: one `@font-face`, `font-weight: 200 800`, `format("woff2-variations")`, using the package's latin `unicode-range`.
  - Write the tokens and motion CSS to the Global Constraints values.
- [ ] **Step 4: Run** `pnpm test:unit && pnpm typecheck && pnpm lint`. Expected: pass.
- [ ] **Step 5: Commit** `feat: add shared theme motion layer and Living type tokens and font`

### Task 3: Living type layout: header, menu, picker, footer

**Files:**
- Create: `app/themes/living-type/views/LayoutView.vue`, `app/themes/living-type/components/LtHeader.vue`, `app/themes/living-type/components/LtMenu.vue`, `app/themes/living-type/components/LtThemePicker.vue`, `app/themes/living-type/components/LtModeToggle.vue`, `app/themes/living-type/components/LtFooter.vue`
- Modify: `app/themes/registry.ts` (register `layout`)
- Test: `tests/unit/livingTypeLayout.test.ts`, `tests/e2e/livingType.spec.ts` (new; later tasks add to it)

**Interfaces:**
- Consumes: `useMenuButton`, `useThemePicker`, `useThemeStore().toggle()`, `motion.css`, `tokens.css`, `fonts.css`.
- Produces: `LayoutView` with a default slot. It renders:
  - the skip link `Skip to content`, to `#main`
  - `<header>` holding the wordmark link "David Miller" to `/` and a `<nav aria-label="Primary">` with links Work, Writing, Résumé, About, Contact
  - the current page marked `aria-current="page"` with a 2px accent bar under it
  - `LtModeToggle`, then `LtThemePicker`
  - `<main id="main">` around the slot, then `LtFooter`
  - Below 768px the nav collapses into the "Menu" button, which opens `LtMenu`.

- [ ] **Step 1: Write the failing tests.**
  - The unit test mounts `LayoutView` with the store active as `living-type`. It asserts: the skip link is first in DOM order; there are 5 nav links; `aria-current` is on the matching route; no element has text starting `$` or `~/`; `TheCommandPalette` is not rendered.
  - e2e: with `ds-theme-name=living-type`, on `/`:
    - `html` has `data-theme-name="living-type"`
    - Tab once focuses "Skip to content"
    - the picker opens with ArrowDown, Escape returns focus to it, and choosing "Default" swaps to the terminal nav without a reload (the `window` marker survives)
    - at 390px, "Menu" opens a `dialog` named "Menu", Escape closes it and focus returns to "Menu"
    - pressing ⌘K/Ctrl+K opens nothing
- [ ] **Step 2: Run** both. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The picker mirrors the default picker's ARIA (menu button with `menuitemradio`) on `useMenuButton`, as a pill.
  - `LtMenu` is a full-screen `role="dialog" aria-modal="true" aria-label="Menu"`. It focuses the first link on open, keeps Tab inside, closes on Escape and on route change, locks body scroll, and contains the picker (`placement="up"`) and the mode toggle.
  - The footer holds the name, the year using the same `useState("build-year")` pattern as `TheFooter`, and GitHub and LinkedIn links from `resume.yml`.
  - Import `~/themes/shared/motion.css`, `../tokens.css` and `../fonts.css` in `LayoutView`.
  - Set `body` ground and ink, scoped to the theme selector.
- [ ] **Step 4: Run** the unit tests, then generate and run e2e with `-g "living type"`. Expected: pass.
- [ ] **Step 5: Commit** `feat(living-type): layout with header, menu, theme picker and footer`

### Task 4: Living type home

**Files:**
- Create: `app/themes/living-type/views/HomeView.vue`, `app/themes/living-type/components/LtHeroName.vue`, `app/themes/living-type/components/LtRow.vue`, `app/themes/living-type/components/LtStackSpecimen.vue`
- Modify: `app/themes/registry.ts` (register `home`)
- Test: `tests/unit/livingTypeHome.test.ts`; extend `tests/e2e/livingType.spec.ts`

**Interfaces:**
- Consumes: `useEntrance("living-type")`, `useFeaturedWork()`, `useRecentPosts(3)`, `useResume()`, the `about` collection's `summary` (keyed `useAsyncData("about-summary", ...)` selecting `summary` only).
- Produces: `LtRow`, reused by Tasks 5 and 6. Props: `to: string`, `title: string`, `meta: string[]` (shown as separate cells, never joined with middle dots), `headingLevel: "h2" | "h3"`. It renders a block link with the edge and shift hover.

**Sections, in order:**
1. **Hero.** Fills the first screen.
   - `LtHeroName`: an `<h1>` holding `<span class="sr-only">{name}</span>` plus an `aria-hidden` span of per-letter spans, with a word gap. Hover per letter as in Global Constraints. The h1 is in one `.m-line`.
   - Then the `.m-rule`, then a grid: the lead (`about.summary`) and the buttons "View résumé" (`/resume`, primary) and "Email me" (`mailto:` the `resume.header.email`, secondary).
   - The name comes from `resume.header.name`.
2. **"Selected work".** An `LtRow` per featured project (meta: year, role), then the link "All work".
3. **"The stack": the dealt moment.**
   - The résumé `skills` groups set as large type: group name as an h3, then items as one flowing line per group.
   - One native `<input type="range" min="200" max="800" step="1">`, labelled "Type weight" with a visible label and the live value. It sets `--lt-specimen-wght` on the section; opsz follows the font size automatically.
   - It moves only when the visitor moves it, so reduced motion changes nothing. Keyboard arrows work natively.
   - Ruling: a visitor-driven type specimen, not a scroll-triggered effect, because the spec bans scroll reveals. Cost if wrong: swap the section.
4. **"Writing".** An `LtRow` per recent post (meta: formatted date), then "All writing". The whole section is omitted when there are no posts.
5. **Close.** The heading "Get in touch", the email address set large as a `mailto:` link, and the GitHub and LinkedIn links.

- [ ] **Step 1: Write the failing tests.**
  - The h1's accessible text is exactly "David Miller".
  - `data-enter` is present on the first mount and absent on a remount in the same app.
  - With `useRecentPosts` returning `[]` there is no "Writing" heading.
  - The range input has the accessible name "Type weight", and changing it to 300 sets `--lt-specimen-wght: 300` on the section.
  - Both hero buttons are at least 44px tall in e2e.
  - e2e at 390px and 320px: `document.documentElement.scrollWidth <= innerWidth`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Only the hero carries `data-enter`, bound to `enter`. Sections below render statically.
- [ ] **Step 4: Run** the unit tests and e2e. Expected: pass. Take screenshots at 1440, 1024, 768 and 390 in both modes with the Playwright MCP, then review them against the taste-skill checklist ("Your eyes", "Motion", "Keyboard and head") and fix what fails.
- [ ] **Step 5: Commit** `feat(living-type): home with name hero, work and writing rows, stack specimen`

### Task 5: Work index and work detail

**Files:**
- Create: `app/themes/living-type/views/WorkIndexView.vue`, `app/themes/living-type/views/WorkDetailView.vue`, `app/themes/living-type/components/LtArticle.vue`
- Modify: `app/themes/registry.ts` (register `workIndex`, `workDetail`)
- Test: `tests/unit/livingTypeWork.test.ts`; extend the e2e

**Interfaces:**
- Consumes: the `projects: WorkCollectionItem[]` prop (index) and the `project: WorkCollectionItem` prop (detail), the same as default; `LtRow`; `useProjectSiblings`; `useHeadingAnchors`; `ContentRenderer`.
- Produces: `LtArticle`, reused by Task 6. Props: `title: string`, `facts: { label: string; value: string }[]` (rendered as a `<dl>`), plus a `body` slot. It renders the title at `--lt-step-5`, the facts, and the body inside `.prose` at a 68ch measure.

- [ ] **Step 1: Write the failing tests.**
  - Index: one row per project, newest year first; an h1 "Work"; no grid of cards (no element with `display: grid` holding more than one row).
  - Detail: h1 is the project title; the `dl` has Year, Role and Stack; prev/next links at the foot use the sibling titles; ArrowLeft navigates to `prev`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Write prev/next as two `LtRow`s labelled "Previous project" and "Next project". The heading-anchor toast is styled with tokens.
- [ ] **Step 4: Run.** Expected: pass. Take screenshots of `/work` and `/work/01-jump` at 1440 and 390 in both modes, and review them.
- [ ] **Step 5: Commit** `feat(living-type): work list as rows and project article`

### Task 6: Writing index and post

**Files:**
- Create: `app/themes/living-type/views/WritingIndexView.vue`, `app/themes/living-type/views/PostView.vue`
- Modify: `app/themes/registry.ts` (register `writingIndex`, `post`)
- Test: `tests/unit/livingTypeWriting.test.ts`; extend the e2e

**Interfaces:**
- Consumes: the `posts` prop and the `post` prop, the same as default; `LtRow`; `LtArticle`; `usePostSiblings`; `readingMinutes`; `fmtPostDate`.

- [ ] **Step 1: Write the failing tests.**
  - Index: posts are grouped under year h2s, newest first; with `posts: []` it shows "No posts yet." and no year headings.
  - Post: the facts are Published (formatted date), Reading time ("N min") and Tags; prev/next work as in Task 5.
  - Drafts can't reach the view (pages filter them), so there is no draft case here.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** Build the post page from `LtArticle`. Tags are plain text in the `dl`, not chips.
- [ ] **Step 4: Run.** Expected: pass. Take screenshots in dev, where drafts exist, at 1440 and 390 in both modes, and review them.
- [ ] **Step 5: Commit** `feat(living-type): writing list and post article`

### Task 7: About, contact, résumé and error

**Files:**
- Create: `app/themes/living-type/views/AboutView.vue`, `app/themes/living-type/views/ContactView.vue`, `app/themes/living-type/views/ResumeView.vue`, `app/themes/living-type/views/ErrorView.vue`
- Modify: `app/themes/registry.ts` (register `about`, `contact`, `resume`, `error`; the theme now defines all ten views)
- Test: `tests/unit/livingTypePages.test.ts`; extend `tests/unit/themeRegistry.test.ts` and the e2e

**Interfaces:**
- Consumes: the `about` prop; `useResume()`; `fmtDate`; the `error` prop; `useErrorSuggestion()`; `ResumePrintView` (shared, print-only).

**Pages:**
- **About:** h1 "About", then the `about.md` body through `ContentRenderer` in `.prose`.
- **Contact:** h1 "Contact".
  - The email is set large as a `mailto:` link, with a "Copy email" pill. On success it says "Copied" through an `aria-live="polite"` region for 2 s.
  - Then GitHub and LinkedIn links.
  - The facts are the same ones the default `ContactView` shows today.
- **Résumé:** a document on screen, `print:hidden`, with `<ResumePrintView />` kept for print, so print output is the same in every theme.
  - Header: name as h1, title and subtitle, location, and email, GitHub and LinkedIn as links.
  - Then Summary, then Experience (per role: role and company as h3, dates via `fmtDate`, location, bullets, tech as a plain line), then Skills (groups as a `dl`), then Education and Certifications.
  - A "Download PDF" pill calls `window.print()`.
- **Error:** the status code set at hero size (it doesn't rise; static), then a one-line message ("This page doesn't exist." for 404, else the `error.message` or "Something went wrong.").
  - If there is a suggestion, a "Did you mean" link uses `onLinkClick`.
  - Then links to Home, Work and Writing, all through `onLinkClick`.
  - `<main>` comes from the layout. Confirm `app/error.vue` still renders inside the layout; if it doesn't, wrap it the same way default's error view does today.

- [ ] **Step 1: Write the failing tests.**
  - `themeRegistry.test.ts`: `THEME_VIEWS["living-type"]` has every name in `VIEW_NAMES`.
  - Résumé: the h1 is the résumé name; there is one h3 per experience entry; `ResumePrintView` is present.
  - Contact: clicking "Copy email" writes to the stubbed `navigator.clipboard` and the live region says "Copied".
  - Error: a 404 at `/wrk` shows a link to `/work`; a ctrl-click is not prevented.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: pass. Take screenshots of all four pages at 1440 and 390 in both modes, plus a print preview of `/resume` (`page.emulateMedia({ media: "print" })`), and review them.
- [ ] **Step 5: Commit** `feat(living-type): about, contact, document résumé and error pages`

### Task 8: Cross-theme verification and taste-skill checks

**Files:**
- Modify: `tests/e2e/a11y.spec.ts`, `tests/e2e/livingType.spec.ts`, `CLAUDE.md`
- Test: the e2e suites above

- [ ] **Step 1: Extend the a11y matrix.**
  - Loop `THEMES = ["default", "living-type"]` × `MODES` × `PAGES`, setting `ds-theme-name` in the init script and asserting `data-theme-name` before the scan.
  - Add the picker-open and menu-open scans for living-type.
- [ ] **Step 2: Add switch-in-place e2e.**
  - On `/work/01-jump` in default, pick "Living type". The h1 is still the project title, the URL is unchanged and there was no reload.
  - Go back to `/` with `page.goBack()` after an earlier client navigation: the hero has no `data-enter` on that second mount.
- [ ] **Step 3: Run** `pnpm typecheck && pnpm lint && pnpm test:coverage && pnpm generate && node scripts/check-route-budget.mjs && E2E_PORT=3100 pnpm test:e2e`. Expected: all green, the route JS under 122880 bytes, coverage at least 80/75.
- [ ] **Step 4: Run the taste-skill checks** against a build with Living type as the site default.
  - Temporarily set `theme: living-type` in `content/site.yml`, run `pnpm generate`, then from the repo root (skill path `/home/seraph/.claude/plugins/cache/taste-skill/taste-skill/2.5.1/skills/taste-skill`):
    - `node <skill>/scripts/copy-lint.mjs .output/public/index.html --kind service`
    - `node <skill>/assets/layout/check.mjs --url .output/public/index.html --root .output/public --profile .taste-skill/chrome-check --sizes 1440x900,1024x768,768x1024,390x844 --shots .taste-skill/shots`
    - `node <skill>/scripts/perf.mjs .output/public/index.html --root .output/public --profile .taste-skill/chrome-check`
  - Fix real findings. A finding that comes from a marketing-page rule the spec overrides (photographs, dealt hero, one section per screen) goes in the ledger with its reason, not into the code.
  - Restore `content/site.yml` with `git checkout content/site.yml`, add `.taste-skill/` to `.gitignore`, and regenerate.
- [ ] **Step 5: Update `CLAUDE.md`.**
  - `app/themes/shared/motion.css` is the shared motion layer for non-default themes.
  - Living type keeps the command palette out, as it is default-only.
  - Shared logic belongs in composables, never in a theme's view.
- [ ] **Step 6: Commit** `test: cover Living type across pages, modes and theme switches; document shared motion layer`
