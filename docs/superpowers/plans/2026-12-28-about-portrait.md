# About page portrait Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show David's portrait on `/about` in all three themes, set from `content/about.md`.

**Architecture:** A `portrait: { src, alt }` frontmatter field on the `about` collection; each theme's `AboutView` renders it in its own frame with one entrance. The image is prepared once into `public/images/portrait.webp`.

**Tech Stack:** Nuxt 4, @nuxt/content 3 (zod schema), Vue 3, Vitest + @nuxt/test-utils, Playwright, ImageMagick (one-off image prep).

**Spec:** `docs/superpowers/specs/2026-12-28-about-portrait-design.md`

## Global Constraints

- Source photo: David's headshot (896x1088), kept outside the repo. Never copy it into the repo.
- Output: `public/images/portrait.webp`, exactly 800x1000 (4:5), centre crop, quality 82.
- Frontmatter: `portrait: { src: /images/portrait.webp, alt: David Miller }`.
- Every `<img>`: `width="800" height="1000" decoding="async"`, CSS `aspect-ratio: 4 / 5; object-fit: cover; width: 100%; height: auto`.
- No caption or text under the photo.
- No colour literals in `.vue` files (`noInlineColours.test.ts`); outlines use tokens or `color-mix()` of tokens.
- Each entrance is off under `prefers-reduced-motion: reduce` and the photo is fully visible.
- Do not use `useEntrance` for the portrait.
- `app/pages/about.vue` stays `<ThemedView name="about" :about="about" />` only.

## Review Focus

1. `about.md` without `portrait`: every theme renders the page with no `<img>` and no empty frame. (Task 2 test.)
2. A portrait upload that is not 4:5: the frame keeps 4:5 through CSS `aspect-ratio` and `object-fit`. (Task 3 e2e measures the box ratio.)
3. Reduced motion: the photo is visible with no animation running. (Task 3 e2e.)
4. Light and dark modes: frame and outline stay visible because they use tokens. (Existing `a11y.spec.ts` runs `/about` in both modes for all themes.)
5. JSON-LD with no portrait falls back to `https://digitalseraph.com/og/site.svg`. (Task 1 test.)

---

### Task 1: Portrait content, schema, image and JSON-LD

**Files:**
- Create: `public/images/portrait.webp`, `app/utils/portraitUrl.ts`
- Modify: `content.config.ts` (about schema), `content/about.md` (frontmatter), `app/pages/about.vue` (JSON-LD `image`)
- Test: `tests/unit/aboutPortrait.test.ts`

**Interfaces:**
- Produces: `about.portrait?: { src: string; alt: string }` on `AboutCollectionItem`; `portraitUrl(portrait?: { src: string } | null): string`, returning `https://digitalseraph.com` + `src`, or `https://digitalseraph.com/og/site.svg` when absent.

- [ ] **Step 1: Write the failing test** `tests/unit/aboutPortrait.test.ts`:
  - `content/about.md frontmatter sets portrait src and alt`: parse the frontmatter with `yaml`; `portrait.src` is `/images/portrait.webp`, `portrait.alt` is `David Miller`.
  - `the portrait file is an 800x1000 WebP`: `public/images/portrait.webp` starts with `RIFF....WEBP`; read the size from its `VP8 `, `VP8L` or `VP8X` chunk header; width 800, height 1000.
  - `portraitUrl returns the absolute URL`: `portraitUrl({ src: "/images/portrait.webp" })` is `https://digitalseraph.com/images/portrait.webp`.
  - `portraitUrl falls back to the site image`: `portraitUrl(undefined)` and `portraitUrl(null)` are `https://digitalseraph.com/og/site.svg`.
- [ ] **Step 2: Run** `pnpm exec vitest run tests/unit/aboutPortrait.test.ts`. Expected: FAIL.
- [ ] **Step 3: Make the image:** `magick "<source>" -gravity center -crop 870x1088+0+0 +repage -resize 800x1000 -quality 82 public/images/portrait.webp`; `identify public/images/portrait.webp` prints `800x1000`.
- [ ] **Step 4: Implement** the schema (`portrait: z.object({ src: z.string(), alt: z.string().min(1) }).optional()` beside `summary`), the frontmatter, `portraitUrl`, and `image: portraitUrl(about.value?.portrait)` in the JSON-LD.
- [ ] **Step 5: Run** the test and `pnpm typecheck`. Expected: PASS, clean.
- [ ] **Step 6: Commit** `feat: add the About portrait to content`.

### Task 2: Render the portrait in the three themes

**Files:**
- Modify: `app/themes/default/views/AboutView.vue`, `app/themes/living-type/views/AboutView.vue`, `app/themes/departures-board/views/AboutView.vue`
- Test: `tests/unit/aboutPortraitViews.test.ts` (new; mounts all three views)

**Interfaces:**
- Consumes: `about.portrait?: { src; alt }` (Task 1).
- Produces: in each view an `<img class="about-portrait">` inside an element with class `about-portrait-frame`. The Departures board frame also holds six `<span class="db-portrait__slat" aria-hidden="true">`.

- [ ] **Step 1: Write the failing test** `tests/unit/aboutPortraitViews.test.ts`, `it.each` over the three views, `ContentRenderer` stubbed:
  - `renders the portrait with fixed dimensions`: with `portrait: { src: "/images/portrait.webp", alt: "David Miller" }`, `img.about-portrait` has `src` `/images/portrait.webp`, `alt` `David Miller`, `width` `800`, `height` `1000`, `decoding` `async`.
  - `renders no frame without a portrait`: `.about-portrait-frame` does not exist.
  - `adds no caption`: the frame has no `figcaption` and `frame.text().trim()` is `""`.
  - Departures board only, `six aria-hidden slats`: 6 `.db-portrait__slat`, each `aria-hidden="true"`.
  - Default only, `labels the frame like the sidebar cards`: the label above the frame reads `$ cat portrait.webp`.
- [ ] **Step 2: Run** `pnpm exec vitest run tests/unit/aboutPortraitViews.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** per the spec's Design section:
  - Default: first item in the `<aside>`; label `$ cat portrait.webp` with the same classes as the `$ cat now.md` label; frame `rounded-md border border-[var(--accent)] overflow-hidden`; entrance `clip-path: inset(0 0 100% 0)` to `inset(0)`, 900ms, `steps(12, end)`.
  - Living type: grid around body and portrait from `lg` (`minmax(0, 68ch) minmax(240px, 340px)`, gap `var(--lt-step-5)`); below `lg` the frame follows the title, `max-width: 280px`; outline `1px solid color-mix(in srgb, var(--lt-ink) 12%, transparent)`, `outline-offset: -1px`; entrance via the shared `m-up` class under a `data-enter` attribute on the frame.
  - Departures board: frame `background: var(--db-tile); border: 1px solid var(--db-line)`; a 1px middle seam in `var(--db-seam)` via `::after`; six absolute slats, each one sixth of the height, `background: var(--db-tile)`, `transform-origin: top`, keyframes `rotateX(0)` to `rotateX(-90deg)`, 420ms, delay `index * 70ms`, fill mode `both`; below `lg` the frame comes before the body, `max-width: 280px`.
  - All three: a `prefers-reduced-motion: reduce` block with `animation: none`, and `display: none` on the slats.
- [ ] **Step 4: Run** the new test plus `livingTypePages`, `departuresBoardPages`, `noInlineColours`, `themeBoundaries`, then `pnpm lint`. Expected: PASS, clean.
- [ ] **Step 5: Commit** `feat: show the About portrait in every theme`.

### Task 3: End-to-end check

**Files:**
- Create: `tests/e2e/aboutPortrait.spec.ts`

**Interfaces:**
- Consumes: `img.about-portrait`, `.about-portrait-frame` (Task 2); theme switching through `localStorage` `ds-theme-name`, as in `tests/e2e/a11y.spec.ts`.

- [ ] **Step 1: Write the test**, for each of `default`, `living-type`, `departures-board`:
  - `/about shows the portrait (<theme>)`: the image is visible, `naturalWidth` is 800, its box ratio is 4:5 within 1px.
  - `/about portrait rests under reduced motion (<theme>)`: with `reducedMotion: "reduce"`, `frame.getAnimations({ subtree: true })` is empty and the image is visible.
- [ ] **Step 2: Run** `pnpm build` with the CI dummy Studio env (`.github/workflows/ci.yml`), then `E2E_PORT=3100 pnpm test:e2e`. Expected: all pass, `a11y.spec.ts` `/about` included.
- [ ] **Step 3: Look** at `/about` in each theme at 1440 and 390, dark and light (screenshots); edges line up, nothing overlaps.
- [ ] **Step 4: Commit** `test: cover the About portrait end to end`.
