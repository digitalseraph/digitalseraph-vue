# Admin area and site themes: design spec

**Date:** 2026-12-27
**Project:** `digitalseraph-vue`
**Status:** Approved 2026-12-27
**Extends:** `2026-04-18-digitalseraph-vue-design.md` (which stays the spec for the `default` theme)
**Prerequisite:** Phases 1-3 of `2026-12-27-site-review-findings.md` (see section 9)

---

## 1. Intent

David wants two things:

1. **An admin area** where he can edit posts, projects and his résumé in the browser.
2. **Themes.** The current terminal look becomes the `default` theme. Two new themes join it: **Living type** and **Departures board**. David sets the site's default theme; each visitor can switch the theme they see, for themselves only.

The new themes must look clean, professional, memorable and unique, "not vibe coded", and **nothing like the current terminal theme**. Every page and component matches the active theme. Terminal components (typing hero, `$` kickers, scanlines, grid backdrop, résumé shell) appear only in `default`. Micro-animations run throughout, with a polished opening animation.

### Goals

- Edit all content (posts, projects, résumé, about, site settings) from a browser, with every save stored as a git commit in this repo.
- Three themes, each with a light and a dark mode, each changing structure and motion as well as colour.
- David alone can sign in to the admin.
- The public site stays prebuilt and fast. Visitors on the default theme never wait for a theme switch.

### Non-goals

- Visitors creating their own themes, or David editing theme colours in the admin (themes are a fixed set built in code).
- Instant publishing. A saved change goes live after Cloudflare rebuilds the site, about 1-3 minutes.
- Pull-request review of edits. Nuxt Studio commits straight to the branch; a PR flow is not available yet.
- Multiple editors or roles.

### Anti-goals (failure even if it works)

- A new theme that reads as the terminal theme recoloured.
- A theme that looks templated or AI-generated (cream + terracotta, SaaS card kit, uppercase eyebrows, middle-dot strings, `→` on buttons).
- Text a visitor could be reading hidden behind animation, or any motion that ignores `prefers-reduced-motion`.
- Content moving out of the repo, or the admin opening to anyone but David.

---

## 2. Decisions taken in brainstorming

| Question | Decision |
|---|---|
| Where content lives | Stays in the repo as Markdown and YAML. Each admin save is a git commit. |
| Admin tool | **Nuxt Studio** (`nuxt-studio`, MIT, self-hosted) over Sveltia CMS or a custom admin. |
| Theme ownership | David picks the site default; visitors may override it for themselves. |
| Theme source | A fixed set built in code. |
| Themes | `default` (current terminal), `living-type` (option 2), `departures-board` (option 8). |
| Theme reach | Every page and component; terminal components only in `default`. |
| Switching mechanism | Prebuild in the site default; switch in the browser after load for visitors who chose another theme. |
| Order | Foundation fixes, then themes, then admin. |

The approved visual references are options 2 and 8 in `.superpowers/brainstorm/1992866-1798374335/content/pro-theme-ten-refined.html` (local, gitignored). Section 5 restates everything the builder needs from them.

---

## 3. Approaches considered

### Admin

| Approach | Trade-off | Outcome |
|---|---|---|
| **Nuxt Studio** | Official for Nuxt Content, reads the existing `content.config.ts` collections and builds forms from them, commits to GitHub. Needs server routes for login, so the site moves from `preset: "static"` to a Workers build with prerendered public pages. | **Chosen** |
| Sveltia CMS | Fully static, but every collection is described a second time in its own `config.yml`, and its preview can't render Nuxt components. | Rejected |
| Custom admin | Full control, but the most code, and login and security are ours to own. | Rejected |

### Theme switching

| Approach | Trade-off | Outcome |
|---|---|---|
| **Prebuild in the site default, switch in the browser** | Default visitors and crawlers get the prebuilt page instantly. A visitor on another theme sees the page held hidden briefly (about 100-300ms) while it re-renders, then that theme's opening plays. | **Chosen** |
| Prebuild every page per theme, choose at the edge by cookie | No delay for anyone, but three times the build output and non-trivial per-theme routing in Nuxt. | Rejected |
| CSS-only theming | Can't swap structure (flip board vs terminal vs document résumé). | Rejected |

---

## 4. Theme system

### 4.1 Shape

Each theme lives in its own folder and owns its tokens, fonts and components:

```
app/themes/
  registry.ts            # theme ids, labels, default, component map loaders
  default/               # current terminal look, moved here
    tokens.css
    components/          # TerminalHero, ResumeTerminal, SectionKicker, GridBackdrop, ...
  living-type/
    tokens.css
    fonts.css            # Bricolage Grotesque (self-hosted)
    components/
  departures-board/
    tokens.css
    fonts.css            # Martian Mono + Geist (self-hosted)
    components/
```

- **Content and data are shared.** Composables (`useResume`, the shared content index from Phase 3) and content collections stay theme-agnostic. Themes only decide presentation.
- **Themed slots.** Pages render named slots (for example `<ThemedHero>`, `<ThemedResume>`) that resolve to the active theme's component through the registry. Each theme's components are separate async chunks, so a visitor downloads only the theme they use.
- **Slots to theme**, at minimum: nav bar, mobile nav, footer, hero, section header, project card or row, post card or row, work index, work detail header, writing index, post layout and meta, about page, contact page, résumé page, command palette, 404 page, theme picker. Primitives that carry no look of their own (for example `CopyInline` behaviour) can stay shared and take their look from tokens.
- **Tokens.** Every theme defines the same token names (colours, type scale, radii, motion), so shared components work in any theme. Colours stay in tokens only, as the project's `CLAUDE.md` requires.
- **Light and dark.** Every theme defines both modes. The existing light/dark toggle stays and is independent of the theme.

### 4.2 Choosing the theme

- **Site default** is `theme` in a new `content/site.yml` (see section 6). The build reads it, prerenders every page in that theme, and writes the id onto `<html data-site-theme>`.
- **Visitor choice** is stored in `localStorage` under `ds-theme-name`. Choosing "use site default" removes the key. All storage access is wrapped in `try`/`catch`.
- **Pre-hydration script** in `<head>` (extending today's one in `nuxt.config.ts`):
  1. Read `ds-theme-name` and the stored light/dark mode (falling back to `prefers-color-scheme`).
  2. Set `data-theme` (mode) on `<html>` immediately.
  3. If the visitor's theme differs from `data-site-theme`, add `html.theme-pending`, which hides the page (`visibility: hidden` on the app root, never `display: none`, so layout isn't lost).
- **After hydration**, the app loads the chosen theme's chunk, renders it, removes `theme-pending`, and the theme's opening runs.
- **Failsafe:** after 1.5 s at most, `theme-pending` is removed and the visitor sees the site default. The chosen theme still switches in when it has loaded, even late, unless the visitor has picked another one meanwhile. A theme load, at start-up or from the picker, ends after 30 s; if it fails or times out, the current theme stays for this visit and the stored choice is kept. Never leave the page hidden.
- **No JavaScript:** the site default renders. `theme-pending` is only ever added by script, so it can't hide anything without script.

### 4.3 Theme picker

- Sits beside the light/dark toggle in the nav and mobile nav.
- Lists the three themes plus "Use site default".
- Command palette entries: "Theme: Default", "Theme: Living type", "Theme: Departures board".
- In the `default` theme only, the résumé terminal's `theme` command gains `theme list` and `theme <name>`, alongside today's `theme light|dark`.
- Switching while browsing re-renders in place without a reload; the new theme's opening plays once.

---

## 5. The two new themes

Both themes follow one motion system, taken from the taste-skill rules (`motion.md`):

- **Hero entrance, once per visit:** h1 lines rise from word masks (700ms, lines 80ms apart), then lead and buttons fade up 12px (520ms, 60ms apart). Text is readable within about 1.1 s. The theme's signature visual finishes by 1.5 s. Nothing then moves on its own.
- **Hover layer**, on fine pointers only: buttons step up 1px, press 1px down at scale .985; linked cards lift 2px with a darker border and a soft shadow; links draw a 1px underline from the left and leave to the right; photos zoom to 1.03 inside their frame. Tokens: 150ms in, 120ms out, 90ms press.
- **No** overshoot easing, blur, scroll reveals, parallax, tilt or rotation, scrambled text, pulsing dots, or animated width, height or margin.
- **Focus** is a 2px ring in the accent colour, 2px offset, never animated.
- **Reduced motion:** every element shows in its final state, and hover changes colour only.
- **One dealt moment per page** further down the home page (a larger animated section), designed per theme during implementation.

### 5.1 Living type

- **Idea:** the name is the artwork.
- **Palette (light):** ground `#eceef0`, surface `#f7f8f9`, ink `#1b1c1f`, muted `#5c6066`, line `#cfd3d8`, accent oxblood `#8c2232`.
- **Type:** Bricolage Grotesque (variable: opsz, wdth, wght) for everything; hero name about 128px at opsz 96, weight 800.
- **Opening:** the name rises whole, an oxblood 3px rule draws underneath, then the lead and buttons.
- **Signature interaction:** letters of the hero name answer the pointer, thinning to weight 300 and turning oxblood.
- **Lists over cards:** work and writing show as rows. On hover an oxblood edge slides in from the left and the title shifts in.
- **Buttons:** pill-shaped.
- **Dark mode:** to be designed (charcoal ground, lightened oxblood), with every text pair at WCAG AA or better.

### 5.2 Departures board

- **Idea:** a split-flap departures board.
- **Palette (dark):** ground `#1d1f22`, tile `#2a2d31`, ink `#f3f1ea`, muted `#a3a7ad`, line `#4a4f56`, accent amber `#f2b33d` (text on amber uses the ground colour).
- **Type:** Martian Mono for the board, nav and labels; Geist for running text.
- **Opening:** board rows split into tiles, and each tile flips once to its real letter, left to right, row after row, all done by about 1.4 s. No scrambling through random letters.
- **Accessibility:** each board row carries its full text for screen readers, with the tiles hidden from them.
- **Board content is editable** in `site.yml`, so the three lines (name, title, status line) change without code.
- **Light mode:** to be designed (pale grey board, darkened amber), with every text pair at WCAG AA or better.

---

## 6. Admin area (Nuxt Studio)

### 6.1 Platform move

- Replace `nitro.preset: "static"` with the Cloudflare Workers preset. Keep `prerender.crawlLinks`, so every public page is still prebuilt as static assets.
- Only Studio's routes (`/_studio`, `/__nuxt_studio/auth/*`) run as server code.
- Update `wrangler.toml` for a Worker with static assets: `html_handling = "drop-trailing-slash"` and `not_found_handling = "404-page"`. The same settings are in the performance findings.
- Studio's docs don't cover Cloudflare Workers. The first implementation step is a spike proving that login, editing and committing work on the Workers preset. If it fails, stop and come back before going further.
- **Where the spike runs (decided):** a separate throwaway Worker, `digitalseraph-vue-studio-spike` on workers.dev, never the production Worker. `wrangler.staging-migrate.toml` is not a staging site: it uses the production Worker name, so it must not be used for the spike. Deploying the spike uses David's Cloudflare account and is confirmed with him at that step. The throwaway Worker and its OAuth app are deleted once production is switched.
- **D1 (decided):** if the spike shows @nuxt/content needs a D1 binding on the Workers preset, add one (free tier). The spike passes on login, editing, committing and content queries working; D1 being needed is not a failure.
- **Production switch (decided):** David changes the Cloudflare Workers Builds settings (build command, output, secrets) in the dashboard himself, following steps the admin plan writes out.

### 6.2 Login

- A GitHub OAuth app, with callback `https://digitalseraph.com/__nuxt_studio/auth/github` (plus `http://localhost:3000/__nuxt_studio/auth/github` for development).
- Secrets `NUXT_STUDIO_AUTH_GITHUB_CLIENT_ID` and `NUXT_STUDIO_AUTH_GITHUB_CLIENT_SECRET` are stored as Worker secrets, never in the repo.
- `NUXT_STUDIO_AUTH_GITHUB_MODERATORS` is set to David's email only, so no one else can sign in.

### 6.3 What Studio edits

- **Existing collections:** `writing`, `work`, `about`, `resume`.
- **New `site` data collection**, `content/site.yml`, with a zod schema:
  - `theme`: enum `default | living-type | departures-board`, required, default `default`.
  - `board`: the departures-board lines, `{ name, title, status }`, all strings.
  - Room for later site-wide settings.
- Changing `theme` and saving commits `site.yml`, which triggers a rebuild that prerenders in the new default.
- Studio's commit message prefix is set to `content:`, so content commits are easy to tell apart in history.

### 6.4 Media

Uploads go to `public/` and are committed, which is Studio's default. External storage (R2) is out of scope.

---

## 7. Constraints

- Stack stays Nuxt 4, Vue 3, Pinia, Tailwind v4, @nuxt/content v3, deployed on Cloudflare.
- Every colour and type value goes through tokens. No inline colours.
- All motion respects `prefers-reduced-motion`. This updates the `CLAUDE.md` rule that all motion goes through `useParallax`, `useReveal` or `useTyping`: themes get one shared motion layer (tokens plus CSS), and `CLAUDE.md` is updated to say so.
- WCAG 2.2 AA for every theme and mode: contrast, focus, keyboard and reduced motion.
- Fonts are self-hosted, `font-display: swap`, and loaded only for the active theme.
- The theme switch must not cause layout shift on the default theme. On another theme, the hidden period ends within 1.5 s in the worst case; a theme that takes longer switches in after the page is shown, so that switch may move the layout.
- No secrets in the repo.
- **Bundle budget (builder's call, from the findings doc item 8):** replace the 3 MiB `du` check on `.output/public` with a gzip budget on each route's modulepreloaded JS, measured per theme. Theme chunks and font files that a visitor doesn't download don't count. Fonts are subset to Latin, and each theme's font files stay under 120 KB in total.

---

## 8. Testing

- **Unit:** the theme registry, choosing a theme (site default vs stored, invalid stored value, storage that throws), and the `site.yml` schema.
- **Component:** each themed slot renders in each theme. The board's accessible text matches its tiles.
- **End-to-end** (against the built site, per the CI findings):
  - default renders with no `theme-pending`
  - choosing a theme persists across a reload
  - "Use site default" clears the choice
  - the failsafe un-hides the page when the theme chunk is blocked
  - keyboard reaches the picker
- **Accessibility:** axe checks on every page in every theme and mode.
- **Visual:** screenshots of the home and résumé pages per theme and mode.
- **Admin:** a manual checklist for the Workers spike: login as David succeeds, any other GitHub account is refused, an edit commits to the repo, the rebuild publishes it.

---

## 9. Dependencies and order

1. **Foundation fixes (Phases 1-3 of `2026-12-27-site-review-findings.md`)**, required before themes. Details and file references are in that doc:
   - the broken `text-[var(--text-*)]` size classes
   - inline colours moved into tokens
   - the theme store's storage handling
   - the shared content index
   - the hydration fixes in the motion store and the pre-hydration theme script
2. **Theme system and the two new themes:** registry, switching and picker; move the current look into `default`; then Living type, then Departures board.
3. **Admin with Nuxt Studio:** Workers spike first, then the platform move, login, the `site` collection and the default-theme setting. Until this lands, the default theme is changed by editing `content/site.yml` in the repo.

Each stage gets its own implementation plan.

---

## 10. Left to the builder

- Exact component names and how the registry resolves slots (async components, a `resolveThemed()` helper, or similar).
- The dealt moment per theme on the home page, within the motion rules in section 5.
- The dark mode of Living type and the light mode of Departures board, within the stated palettes and AA contrast.
- How résumé, work and writing pages lay out in each new theme, following each theme's idea (document-style résumé, rows over cards in Living type, board-style headers in Departures board).
- The Workers preset name and Studio config details once the spike confirms them.
