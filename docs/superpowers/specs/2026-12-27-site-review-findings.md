# Site review findings and improvement plan

**Date:** 2026-12-27
**Project:** `digitalseraph-vue`
**Source:** six parallel reviews (Vue/Nuxt, accessibility, performance, SEO and content, tests/CI/security, UI design), with the worst findings re-checked by hand.
**Used by:** `2026-12-27-admin-and-themes-design.md` (Phases 1-3 are its prerequisite)

Line numbers are as of commit `805fc0a`.

---

## Phase 1: visible breakage

1. **Type scale never applies.**
   - Tailwind v4 reads `text-[var(--x)]` as a colour, so the 74 uses of `text-[var(--text-display-l|display-m|body-l|mono|mono-l)]` compile to `color:` instead of `font-size`. Verified in `.output/public/_nuxt/entry.*.css`.
   - Headings render at 16px, and the paired dim and accent colours are overridden.
   - Fix: use the `@theme`-generated utilities (`text-display-l`, `text-mono`, ...) or `text-(length:--text-mono)`. Add a CI grep that fails on `text-\[var\(--text-(display|body|mono|label)`. Re-check contrast afterwards: `--text-dim` on `--canvas-raised` is 4.39:1 dark and 4.35:1 light, so lighten it slightly.
2. **/resume layout.**
   - `app/pages/resume.vue:22` sets `.screen-only { display: block }`, which overrides the terminal's grid. Change it to `display: contents` or `print:hidden`.
   - At 390px the page overflows sideways (scrollWidth 501). Add `min-w-0` on the grid children and the prompt input, and `overflow-x-auto` on the sidebar strip.
3. **Placeholder posts are live.** Both files in `content/writing/` have the body "Full post body placeholder.". Set them to `draft: true`, hide `WritingTeaser` when the list is empty, and add an empty state to `writing/index.vue`.
4. **Keyboard trap.** `ResumePrompt.vue:50-63` takes every Tab and Shift+Tab. Only complete on Tab when the input has text, never take Shift+Tab, and let Esc blur the input.
5. **Employer-internal details.** `content/work/01-jump.md` (an internal hostname on line 7, infrastructure on lines 17 and 21), `content/about.md:10`, and the hardcoded "Cox Communications" in `HeroTerminal.vue`. Owner decision pending.

## Phase 2: platform and CI

6. **`public/_headers`:**
   - `/_nuxt/*` gets `Cache-Control: public, max-age=31536000, immutable`, except `/_nuxt/builds/*`, which stays revalidating.
   - Fonts get a long `max-age`.
   - Add CSP (report-only first; the inline theme script and JSON-LD need hashes), HSTS, `nosniff`, `Referrer-Policy` and `Permissions-Policy`.
7. **`wrangler.toml`:**
   - `html_handling = "drop-trailing-slash"`: every slash-less URL currently 307-redirects.
   - `not_found_handling = "404-page"`: production currently returns an empty 404.
8. **CI:**
   - Add type checking (`vue-tsc` / `nuxt typecheck`), `@nuxt/eslint`, and `@vitest/coverage-v8` with 80% thresholds.
   - Run end-to-end tests against the built output, with `@axe-core/playwright`, Playwright `retries`/`forbidOnly`, and artifact upload on failure.
   - Pin actions to SHAs, add `permissions: contents: read` and Dependabot.
   - Replace the 3 MiB `du` budget on `.output/public`, which is dominated by SQLite WASM visitors rarely download, with a gzip budget on each route's modulepreloaded JS (about 99 KB on `/` today; budget 120 KB) and Lighthouse resource assertions.
9. **Dependencies and tests:**
   - Upgrade `nuxt` and `@nuxt/content` to clear the build-time audit findings (2 critical, 37 high, none shipped to the browser).
   - Fix `tests/unit/theme.test.ts` on Node 25+ (the built-in `localStorage` shadows happy-dom's).
   - Remove the unused `motion-v`, `@vueuse/core` and `@fontsource/*`.

## Phase 3: data and correctness

10. **Shared content index.**
    - One `useAsyncData` key that selects only `stem`, `title`, `year` and `date` for work and writing. The command palette, the résumé terminal, `error.vue` and the work/writing navigation use it instead of separate `.all()` queries that ship full bodies.
    - This removes about 15 KB from every page payload.
    - It also stops `ProjectPreview`/`PostPreview` from downloading the roughly 1 MB SQLite WASM on `cat projects/*.md`: pass the record in instead of querying.
11. **Hydration:**
    - Initialise `stores/motion.ts` in `onMounted` or a client plugin, not during setup in `AppLayout.vue:14`.
    - Make the pre-hydration theme script also honour `prefers-color-scheme`.
    - Compute the footer year and the print date on the client.
    - Wrap all `localStorage` access in `stores/theme.ts` in `try`/`catch`.
12. **Correctness:**
    - `error.vue:70,94,95`: `@click="home"` overrides each link's target.
    - `writing/[slug].vue` doesn't filter drafts.
    - `useArrowNav` fires on Cmd/Ctrl+K and other modifier combinations.
    - Typing and animation timers aren't cancelled on unmount (`useTyping`, `HeroTerminal`, `ResumeTerminal`).
    - Inline colours in `ProjectCard.vue:56-76` and `ResumePrintView.vue:75-107` should move into tokens.

## Phase 4: accessibility and SEO depth

13. **Résumé as real text.** Show `ResumePrintView` on screen as a document view with an h1, not `aria-hidden`. Await the résumé data at build time so it's in the HTML. Add a visible "Download PDF" action.
14. **Command palette:** combobox ARIA, a focus trap, focus return on close, and a non-colour selected state.
15. **Smaller accessibility fixes:**
    - Keep the nav visible when it has focus, and add `scroll-padding-top`.
    - Make the heading anchors real links.
    - Keep copy-button live regions always rendered.
    - Add pause controls to the marquee and the résumé teaser.
    - Fix the theme toggle, which has both a dynamic label and `aria-pressed`.
16. **SEO:**
    - 1200x630 PNG Open Graph images (the SVG ones don't render on social platforms).
    - Canonical URLs and `og:url`.
    - A unique `description` per page.
    - `titleTemplate`.
    - Person and BlogPosting JSON-LD through one `useJsonLd` helper.
    - Real `lastmod` in the sitemap.
    - The site URL in `runtimeConfig`.
    - A global RSS alternate link.

## Phase 5: design polish

17. **Calls to action:** one primary call to action in the hero, and a visible availability line.
18. **Consistent components:** one `TagChip` with 2px radius and no wrapping, one `PageHeader`, two container widths, and the email as a `mailto:` link with a separate copy button.
19. **Less motion:**
    - Static section kickers, and faster hero typing.
    - No scanlines or separator flicker.
    - One glow instead of two.
    - The scroll rail and reading progress bar as CSS scroll-driven animations.
