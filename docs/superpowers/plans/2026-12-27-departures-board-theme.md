# Departures board theme implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the `departures-board` theme: every page restyled as a split-flap departures board, in dark and light, on the shared motion layer Living type introduced.

**Architecture:**
- Mirrors Living type (`docs/superpowers/plans/2026-12-27-living-type-theme.md`, merged as `dafab2f`):
  - all ten views live in `app/themes/departures-board/views/`
  - the theme's own components live in `app/themes/departures-board/components/` with a `Db` prefix
  - `tokens.css`, `fonts.css` and `chrome.css` are imported by the theme's `LayoutView` and by its `ErrorView`
- The board is one component, `DbBoard`. It renders rows of letter tiles from plain strings.
- A pure module, `boardTiles.ts`, splits the text into words and tiles and computes the flip delays, so timing and wrapping are unit-tested without a browser.
- The mobile menu's dialog logic moves out of `LtMenu` into a composable first, so both themes share it.

**Tech Stack:** Nuxt 4.7, Vue 3.5, Pinia 3, @nuxt/content 3.17, Vitest 4 + happy-dom, Playwright + axe. Fonts come from `@fontsource-variable/martian-mono@6.0.1` and `@fontsource-variable/geist@6.0.1` (both OFL-1.1), with the latin `wght` files copied into `public/fonts/`. No new runtime dependency.

**Spec:** `docs/superpowers/specs/2026-12-27-admin-and-themes-design.md`, sections 4, 5 (5.2 Departures board), 6.3 (`site.board`) and 10. Mockup reference (gitignored, may be gone): `.superpowers/brainstorm/1992866-1798374335/content/pro-theme-ten-refined.html`, block `.fl` and the `tiles()` script. The values that matter are copied below.

**Design skills (binding, David's instruction):** every task that writes a view, component or CSS loads `taste-skill:design-taste-frontend` and `frontend-design:frontend-design` before writing. Where the taste-skill's marketing-page rules (photographs, one section per screen, dealt heroes) conflict with spec section 5, the spec wins; its motion, hover, copy, focus and accessibility rules apply in full.

## Global Constraints

- **Selectors.** All theme CSS is scoped under `:root[data-theme-name="departures-board"]`.
  - Dark: `:root[data-theme-name="departures-board"]:not([data-theme="light"])`.
  - Light: `:root[data-theme-name="departures-board"][data-theme="light"]`.
  - Print: a `@media print` block, placed last in `tokens.css`, repeats the dark selector with the light values and `color-scheme: light`.
  - The shared motion layer `app/themes/shared/motion.css` is reused as it is.
- **Dark palette (spec):** ground `#1d1f22`, tile `#2a2d31`, ink `#f3f1ea`, muted `#a3a7ad`, line `#4a4f56`, accent `#f2b33d`, on-accent `#1d1f22` (text on amber uses the ground colour). Tile seam is `rgba(0, 0, 0, 0.45)`, as token `--db-seam`.
- **Light palette (designed here, contrast checked):** ground `#eceef0`, tile `#dfe2e6`, ink `#1d1f22`, muted `#50555c`, line `#b9bdc3`, accent `#8a5a00`, on-accent `#ffffff`. Tile seam is `rgba(0, 0, 0, 0.12)`. Lowest pair is accent on tile at 4.56:1.
- **Shared token mapping:**
  - `--canvas` = ground, `--canvas-raised` = tile, `--line` = line, `--text` = ink
  - `--text-muted` and `--text-dim` = muted
  - `--accent` = accent, `--on-accent` = on-accent, `--accent-glow` = accent at 30% alpha
  - `--font-display` = Geist, `--font-mono` = Martian Mono
  - Set `color-scheme` to match the mode.
- **Type:**
  - `"Martian Mono"` (fallback `ui-monospace, SFMono-Regular, Menlo, monospace`) for the board, the nav, labels, row metadata and headings.
  - `"Geist"` (fallback `system-ui, sans-serif`) for running text and prose.
  - Files: `public/fonts/MartianMono-latin-wght.woff2` (from the package's `martian-mono-latin-wght-normal.woff2`, weight 100-800) and `public/fonts/Geist-latin-wght.woff2` (from `geist-latin-wght-normal.woff2`, weight 100-900).
  - `format("woff2")`, `font-display: swap`. The OFL texts go beside them as `MartianMono-OFL.txt` and `Geist-OFL.txt`.
- **Board tiles:**
  - Each character is a tile: width `.82em`, line-height `1.3`, background `--db-tile`, radius `3px`, `overflow: hidden`.
  - A 1px seam across the middle (`::after`, `--db-seam`). A 3px gap between tiles.
  - A space is an empty tile. Board text is shown in upper case with CSS (`text-transform: uppercase`); the source string is kept as written.
- **Board sizes:**
  - Hero name `clamp(1.75rem, 6vw, 2.875rem)` (46px max), weight 500.
  - Title row `clamp(1rem, 2.6vw, 1.25rem)` in accent.
  - Status row `clamp(.8125rem, 2vw, .875rem)` in muted.
  - Page headers on inner pages use the title-row size in ink.
- **Board wrapping:** a row wraps only between words. Each word is a `nowrap` group of tiles, so no word breaks across lines at any width down to 320px.
- **Board accessibility:** each row holds its full text in a `.sr-only` span. The tiles sit in an `aria-hidden="true"` span. The row element is the semantic one (`h1`, `p` or `h2`).
- **Opening (home only, once per page load per theme, through `useEntrance("departures-board")`):**
  - Each tile's glyph drops in once from `translateY(-100%)`: 220ms, `--ease-enter`, fill-mode `backwards`.
  - Order is left to right, row after row. Row `r` starts at `r * 220ms`; the tile step is `min(18, 700 / max(1, tiles - 1))` ms.
  - Every tile finishes by 1400ms whatever the text length.
  - No cycling through random letters. Then the lead and buttons fade up (`.m-up`, `--d: 900` and `960`).
- **Hover, press, focus and reduced motion:**
  - All from `motion.css`: `.m-btn`, `.m-link`, `.m-row`, with unitless `--d`.
  - Buttons here use radius `4px`, not pills, set with a theme-scoped override at least 44px tall.
  - Focus is a 2px accent outline with 2px offset, never transitioned.
  - Under reduced motion tiles show their final letters at once and hover changes colour only.
- **No:** `transition: all`, overshoot, blur, scroll-triggered reveals, parallax, tilt, rotation, scrambled or random letters, pulsing, or loops.
- **Lists:** work and writing are timetable rows, never card grids.
- **Default-only:** no terminal components or command palette; the same list as Living type's Global Constraints. Theme switching goes through the picker.
- **Copy:**
  - Sentence case in running text and labels.
  - No em dashes.
  - Buttons are a verb and an object.
  - Facts only from `content/`. The board lines come from `site.yml` `board` (`name`, `title`, `status`); the lead is the `summary` front matter of `about.md`.
  - The only invented words are headings, labels and the board column labels ("Year", "Project", "Role", "Date", "Post").
- **No inline colours.** `tests/unit/noInlineColours.test.ts` keeps passing.
- **Gates for every task:** `pnpm typecheck`, `pnpm lint` and `pnpm test:unit` stay green. Coverage stays at 80 (branches 75).

## Review Focus

1. **Long board text from `site.yml`.** A status line twice as long still finishes by 1.4 s and never overflows at 320px. Pinned by `boardTiles` unit tests in Task 2 and the 320px e2e in Task 4.
2. **Screen reader on the home board.** Each row reads once, as plain text, not letter by letter. Pinned in Task 2 (DOM) and Task 8 (axe).
3. **Visitor in OS light mode.** The pale board is readable with no dark-only colours leaking through, and axe passes. Pinned by the Task 8 a11y matrix.
4. **Switching between all three themes on a deep page.** Living type ↔ Departures board ↔ default without a reload, and no theme's CSS bleeding into another. Pinned in Task 8 e2e (computed body font and ground after each switch).
5. **Zero published posts.** The home writing section is absent, and `/writing` shows "No posts yet." Pinned in Task 4 and Task 6.

---

### Task 1: Share the mobile menu dialog logic

No visual change to Living type.

**Files:**
- Create: `app/composables/useMenuDialog.ts`
- Modify: `app/themes/living-type/components/LtMenu.vue`
- Test: `tests/unit/useMenuDialog.test.ts`

**Interfaces:**
- Produces: `useMenuDialog(open: () => boolean, close: () => void)`.
  - Returns `{ panel: Ref<HTMLElement | null>, panelId: string }`. Bind `ref="panel"` and `:id="panelId"`.
  - It owns, moved verbatim from `LtMenu`:
    - focus of the first link on open
    - the Tab trap
    - Escape to close
    - close on route change
    - body scroll lock
    - close when `(min-width: 768px)` matches, with a guard `window.matchMedia?.`
    - focus return on close
    - the `useId` fallback for a stale template ref
    - cleanup on unmount

- [ ] **Step 1: Write the failing tests.**
  - Opening focuses the first link and sets `document.body.style.overflow = "hidden"`.
  - Shift+Tab on the first link focuses the last.
  - Escape calls `close`.
  - A route change calls `close`.
  - A matchMedia change to matches=true calls `close`.
  - Closing restores overflow and focus, and removes the listeners.
  - With the template ref unset, Tab still wraps, through the id.
- [ ] **Step 2: Run** `pnpm test:unit tests/unit/useMenuDialog.test.ts`. Expected: FAIL, the module is missing.
- [ ] **Step 3: Implement** the composable and make `LtMenu` use it, deleting the moved code.
- [ ] **Step 4: Run** `pnpm test:unit && pnpm typecheck && pnpm lint`, then `pnpm generate && E2E_PORT=3100 pnpm test:e2e -g "living type|Menu"`. Expected: all pass.
- [ ] **Step 5: Commit** `refactor: move the mobile menu dialog logic into useMenuDialog`

### Task 2: Board engine, tokens and fonts

**Files:**
- Create:
  - `app/themes/departures-board/boardTiles.ts`
  - `app/themes/departures-board/components/DbBoard.vue`
  - `app/composables/useBoard.ts`
  - `app/themes/departures-board/tokens.css`
  - `app/themes/departures-board/fonts.css`
  - `public/fonts/MartianMono-latin-wght.woff2`, `public/fonts/Geist-latin-wght.woff2`
  - `public/fonts/MartianMono-OFL.txt`, `public/fonts/Geist-OFL.txt`
- Test: `tests/unit/boardTiles.test.ts`, `tests/unit/dbBoard.test.ts`, `tests/unit/departuresBoardTokens.test.ts`, `tests/unit/useBoard.test.ts`

**Interfaces:**
- Produces:
  - `boardTiles.ts`:
    - `type Tile = { char: string; delayMs: number }`
    - `type BoardWord = Tile[]`
    - `type BoardRow = { text: string; words: BoardWord[] }`
    - `layoutBoard(rows: string[]): BoardRow[]`, with delays per Global Constraints. A space between words is not a tile; the gap between word groups is a tile-width margin.
    - `BOARD_DONE_MS = 1400`, `TILE_FLIP_MS = 220`, `ROW_STEP_MS = 220`.
  - `DbBoard.vue`. Props:
    - `rows: { text: string; as: "h1" | "h2" | "p"; size: "name" | "title" | "status" }[]`
    - `enter: boolean`
    - It renders each row as its `as` element, holding the sr-only text plus the aria-hidden tiles. Delays are set as `--d` only when `enter` is true.
  - `useBoard()`, keyed `"site-board"`, async. It returns `ComputedRef<{ name: string; title: string; status: string } | null>` from `queryCollection("site").first()`.

- [ ] **Step 1: Write the failing tests.**
  - `layoutBoard`:
    - `["DAVID MILLER"]` gives 2 words of 5 and 6 tiles.
    - The first tile's delay is 0.
    - Row 2's first tile starts at 220.
    - For a 90-character status row, every `delayMs + 220 <= 1400`.
    - Characters keep their case.
    - Empty rows give no words.
  - `DbBoard`:
    - The row element's text with `.sr-only` included equals the source text.
    - The tile wrapper has `aria-hidden="true"`.
    - Every word group has the class that sets `white-space: nowrap`.
    - `enter: false` sets no `--d`.
  - Tokens: WCAG contrast ≥ 4.5 for ink, muted and accent on ground and on tile, and for on-accent on accent, in both modes. Every selector is scoped to `departures-board`. A print block exists and uses the light ink.
  - `useBoard`: returns the `board` object from a mocked `site` row, and `null` when there is none.
- [ ] **Step 2: Run** the four tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Fonts come from the two packages (`npm pack` into scratch). Each gets one `@font-face` with the package's latin `unicode-range`.
  - The tile glyph animation is a keyframe `db-flip` (from `translateY(-100%)`). It runs only under `[data-enter]`, with fill-mode `backwards`.
  - It is disabled under `prefers-reduced-motion: reduce`.
- [ ] **Step 4: Run** `pnpm test:unit && pnpm typecheck && pnpm lint`. Expected: pass.
- [ ] **Step 5: Commit** `feat: add the Departures board tile engine, tokens and fonts`

### Task 3: Departures board layout: header, menu, picker, footer

**Files:**
- Create:
  - `app/themes/departures-board/chrome.css`
  - `app/themes/departures-board/nav.ts`
  - `app/themes/departures-board/views/LayoutView.vue`
  - `app/themes/departures-board/components/` `DbHeader.vue`, `DbMenu.vue`, `DbThemePicker.vue`, `DbModeToggle.vue`, `DbFooter.vue`
- Modify: `app/themes/registry.ts` (register `layout`)
- Test: `tests/unit/departuresBoardLayout.test.ts`, `tests/e2e/departuresBoard.spec.ts` (new; describe titled "departures board")

**Interfaces:**
- Consumes: `useMenuDialog`, `useMenuButton`, `useThemePicker`, `useThemeStore().toggle()`, `motion.css`, and the Task 2 CSS.
- Produces:
  - `LayoutView`, with the same DOM contract as Living type's:
    - skip link `Skip to content`
    - `<header>` with the wordmark "David Miller" (Martian Mono, upper case by CSS) linking to `/`
    - `<nav aria-label="Primary">` with Work, Writing, Résumé, About, Contact, and `aria-current` shown as a 2px amber bar
    - the mode toggle, then the picker
    - `<main id="main">`, then the footer
    - the "Menu" button below 768px opens `DbMenu`
  - `chrome.css` holds the theme-scoped `body` rules: ground, ink, `font-family: var(--font-display)`, and a print rule hiding the `.db-*` chrome. It also holds the shared page styles that later tasks use (`.db-page__title`, `.db-rows`, `.db-toast`).

- [ ] **Step 1: Write the failing tests.**
  - Unit: the skip link comes first; there are 5 nav links; `aria-current` is right; no `$` or `~/` text in the chrome; no command palette.
  - e2e with `ds-theme-name=departures-board`:
    - `data-theme-name` is set.
    - The computed body font-family starts with "Geist".
    - The wordmark's computed font-family starts with "Martian Mono".
    - Tab focuses the skip link.
    - The picker opens, Escape returns focus to it, and picking "Living type" swaps the theme without a reload.
    - At 390px, "Menu" opens a dialog named "Menu" and Escape returns focus.
    - Ctrl+K and Meta+K, after a 200ms wait, open no "Command palette" dialog.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** The picker and toggle follow the Living type components' markup and ARIA, restyled: square-ish 4px radius, Martian Mono labels.
- [ ] **Step 4: Run** the unit tests, then generate and run e2e `-g "departures board"`. Expected: pass. Take screenshots of the header at 1440 and 390 in both modes and review them.
- [ ] **Step 5: Commit** `feat(departures-board): layout with header, menu, theme picker and footer`

### Task 4: Departures board home

**Files:**
- Create:
  - `app/themes/departures-board/views/HomeView.vue`
  - `app/themes/departures-board/components/DbRow.vue`
  - `app/themes/departures-board/components/DbStackBoard.vue`
- Modify: `app/themes/registry.ts` (register `home`)
- Test: `tests/unit/departuresBoardHome.test.ts`; extend the e2e

**Interfaces:**
- Consumes: `useEntrance("departures-board")`, `useBoard()`, `useFeaturedWork()`, `useRecentPosts(3)`, `useResume()`, and `about.summary` (`useAsyncData("about-summary", ...)`, as Living type does).
- Produces: `DbRow`, reused by Tasks 5 and 6.
  - Props: `to: string`, `title: string`, `cells: { label: string; value: string }[]`, `headingLevel: "h2" | "h3"`.
  - It renders one timetable row as a block link: title in Martian Mono, cells in fixed columns.
  - On hover an amber left edge (`.m-row`) and the title turns accent.
  - Column positions come from a class per cell count (`db-row--1`, `db-row--2`, `db-row--3`), never `calc()` in grid lines.
  - The visual column labels sit once above a list, `aria-hidden`, because each row already speaks its cells as "Label: value" through sr-only labels.

**Sections, in order:**
1. **Hero.** `DbBoard` with the rows:
   - `board.name` as `h1`, size name
   - `board.title` as `p`, size title
   - `board.status` as `p`, size status
   - `enter` comes from `useEntrance`. Then the lead and the buttons "View résumé" (primary, amber with ground text) and "Email me" (secondary).
2. **"Departures".** The featured work as `DbRow`s: cells Year and Role, column labels "Year", "Project", "Role". Then the link "All work".
3. **"The stack": the dealt moment.**
   - A radio group labelled "Skill group", one option per `resume.skills` group, styled as board buttons. The first group is selected.
   - Below it, a `DbBoard` in a region labelled by the selected group's name shows that group's items, one row per item, size status.
   - Changing the group re-renders the board with `enter` true for that board only, so its tiles flip in once (same timing rules).
   - Under reduced motion it swaps instantly.
   - It moves only on the visitor's choice: no timer, no autoplay.
4. **"Writing".** Recent posts as `DbRow`s (cell: Date), then "All writing". The whole section is omitted when there are no posts.
5. **Close.** The heading "Get in touch", the email as a large Martian Mono `mailto:` link, then the GitHub and LinkedIn links.

- [ ] **Step 1: Write the failing tests.**
  - The h1's accessible text equals `board.name` from a mocked site row.
  - Changing `board.status` in the mock changes the rendered status row (content is editable in `site.yml`).
  - The hero has `data-enter` on the first mount only.
  - The radio group has the name "Skill group". Picking the second group shows its first item's text and sets `data-enter` on the stack board.
  - No writing section when there are no posts.
  - e2e at 320 and 390: no horizontal overflow. The hero buttons are at least 44px tall. After 1500ms, `getAnimations()` on the hero is empty.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the unit tests and e2e. Take screenshots at 1440, 1024, 768, 390 and 320 in both modes, including frames at about 400ms and 900ms. Review them against the taste-skill checklist and fix what fails.
- [ ] **Step 5: Commit** `feat(departures-board): home with split-flap board, timetable rows and stack board`

### Task 5: Work index and work detail

**Files:**
- Create:
  - `app/themes/departures-board/views/WorkIndexView.vue`
  - `app/themes/departures-board/views/WorkDetailView.vue`
  - `app/themes/departures-board/components/DbArticle.vue`
- Modify: `app/themes/registry.ts` (register `workIndex`, `workDetail`)
- Test: `tests/unit/departuresBoardWork.test.ts`; extend the e2e

**Interfaces:**
- Consumes: the `projects` and `project` props, `DbRow`, `DbBoard`, `useProjectSiblings`, `useHeadingAnchors` (ref on the body wrapper only), and `ContentRenderer`.
- Produces: `DbArticle`, reused by Task 6.
  - Props: `title: string`, `facts: { label: string; value: string }[]`.
  - Slots: `body`, `after-facts`.
  - It renders a board-style header: the title as a static `DbBoard` row, `as: "h1"`, size title, `enter: false`. The facts are a `dl` in Martian Mono. The body sits in `.prose`, set in Geist at 68ch.

- [ ] **Step 1: Write the failing tests.**
  - Index: the h1 is "Work" (a static board row); one `DbRow` per project with cells Year and Role, in input order; no card grid.
  - Detail:
    - The h1's accessible text is the project title.
    - The facts are Year, Role and Stack.
    - Links are labelled "Live site", "Source" and "Write-up", shown only when present. An internal `writeup` path uses `NuxtLink` with no `target`.
    - Prev/next rows are labelled "Previous project" and "Next project".
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Take screenshots of `/work` and `/work/01-jump` at 1440 and 390 in both modes, and review them.
- [ ] **Step 5: Commit** `feat(departures-board): work timetable and project article`

### Task 6: Writing index and post

**Files:**
- Create: `app/themes/departures-board/views/WritingIndexView.vue`, `app/themes/departures-board/views/PostView.vue`
- Modify: `app/themes/registry.ts` (register `writingIndex`, `post`)
- Test: `tests/unit/departuresBoardWriting.test.ts`; extend the e2e

**Interfaces:**
- Consumes: the `posts` and `post` props, `DbRow`, `DbArticle`, `usePostSiblings`, `readingMinutes`, `fmtPostDate`.

- [ ] **Step 1: Write the failing tests.**
  - Index: year h2s, newest first; rows with the cell Date; `posts: []` shows "No posts yet." and no year headings.
  - Post:
    - The facts are Published, Reading time ("N min") and Tags, with Tags omitted when there are none.
    - Prev/next rows read "Previous post" and "Next post".
    - A heading-anchor click inside the body shows the toast; a click on the h1 does not.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Take screenshots from `pnpm dev` with drafts temporarily published (not committed) at 1440 and 390 in both modes, and review them. e2e asserts the empty state on the generated build.
- [ ] **Step 5: Commit** `feat(departures-board): writing timetable and post article`

### Task 7: About, contact, résumé and error

**Files:**
- Create: `app/themes/departures-board/views/` `AboutView.vue`, `ContactView.vue`, `ResumeView.vue`, `ErrorView.vue`
- Modify: `app/themes/registry.ts` (register `about`, `contact`, `resume`, `error`, so the theme defines all ten views)
- Test: `tests/unit/departuresBoardPages.test.ts`; extend `tests/unit/themeRegistry.test.ts` and the e2e

**Interfaces:**
- Consumes: the `about` prop, `useResume()`, `fmtDate`, the `error` prop, `useErrorSuggestion()`, `ResumePrintView`.

**Pages:** the same content and behaviour as Living type's Task 7. Each page header is a static board row.
- **Contact:** the email is large in Martian Mono, with a "Copy email" button. An always-mounted `aria-live="polite"` region says "Copied" for 2 s.
- **Résumé:** the on-screen document is `print:hidden`, and `ResumePrintView` handles print.
  - Each section heading is a static board row.
  - Experience is timetable rows with cells Dates and Location, plus bullets.
  - Skills is a `dl`. A "Download PDF" button calls `window.print()`.
- **Error:**
  - It imports `motion.css`, `tokens.css`, `fonts.css` and `chrome.css` itself, because `app/error.vue` renders outside the layout.
  - It renders its own skip link, a minimal header and `<main id="main">`.
  - The status code is a large static board row, `aria-hidden`. The one h1 is the message ("This page doesn't exist." for 404, else `error.message` or "Something went wrong.").
  - A "Did you mean" suggestion and links to Home, Work and Writing, all through `onLinkClick`.
- Page links never set their own colour, so `.m-link:hover` takes the accent.

- [ ] **Step 1: Write the failing tests.**
  - The registry has every `VIEW_NAMES` entry for `departures-board`.
  - Résumé: the h1 is the name; one row per experience entry; `ResumePrintView` is present.
  - Contact: copying writes to the stubbed clipboard, and `.db-contact__status` says "Copied".
  - Error: a 404 at `/wrk` links `/work`; a ctrl-click is not prevented; the skip link is present.
  - e2e:
    - a direct `/nope` load is themed (the body font starts with "Geist") and the Home link works
    - with `reducedMotion` both on and off, hovering the contact email changes its colour to the accent
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Take screenshots of the four pages at 1440 and 390 in both modes, plus the `/resume` print preview, and review them.
- [ ] **Step 5: Commit** `feat(departures-board): about, contact, résumé and error pages`

### Task 8: Three-theme verification and taste-skill checks

**Files:**
- Modify: `tests/e2e/a11y.spec.ts`, `tests/e2e/departuresBoard.spec.ts`, `tests/e2e/themeSwitch.spec.ts`, `CLAUDE.md`

- [ ] **Step 1: Extend the a11y matrix.**
  - Loop `THEMES = ["default", "living-type", "departures-board"]` × `MODES` × `PAGES`.
  - Add the picker-open and menu-open (390x844) scans for `departures-board` in both modes, in `a11y.spec.ts`, under reduced motion.
- [ ] **Step 2: Three-theme switch e2e.**
  - On `/work/01-jump`, switch default → Departures board → Living type → default through the picker.
  - After each switch, assert: the URL is unchanged, there was no reload, the h1 is the project title, and the computed body font-family matches that theme (Space Grotesk, Geist, Bricolage Grotesque).
  - The body background matches that theme's ground.
- [ ] **Step 3: Run** `pnpm typecheck && pnpm lint && pnpm test:coverage && pnpm generate && node scripts/check-route-budget.mjs .output/public/index.html 122880 && E2E_PORT=3100 pnpm test:e2e`. Expected: all green, the route JS under 122880 bytes, coverage at least 80/75.
- [ ] **Step 4: Taste-skill checks.**
  - Temporarily set `theme: departures-board` in `content/site.yml` and generate.
  - Run `copy-lint.mjs`, `check.mjs` (on a scratch copy if it needs `.wrap`/`.btn`, said so in the report) and `perf.mjs`, as in Living type's Task 8.
  - Fix real findings; waive the spec-overridden ones with reasons.
  - Restore `site.yml` with `git checkout content/site.yml` and regenerate.
- [ ] **Step 5: Update `CLAUDE.md`.**
  - The board engine (`boardTiles.ts`, `DbBoard`) and that the board lines are edited in `content/site.yml`.
  - `useMenuDialog` is the shared mobile menu logic.
- [ ] **Step 6: Commit** `test: cover all three themes across pages, modes and switches; document the board`
