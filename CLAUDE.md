# CLAUDE.md — digitalseraph-vue

## Commands

- `pnpm dev` — local dev server (http://localhost:3000)
- `docker compose up` - the same in a container, with a migrated and seeded local D1; `docker compose run --rm test` and `run --rm e2e` run the checks of `.woodpecker/ci.yaml` except Lighthouse. A new check goes in `docker/dev-test.sh` too
- `pnpm build` - production build (Nitro `cloudflare_module`): Worker in `.output/server`, static assets in `.output/public`. `worker/index.mjs` wraps it and is what is deployed; build files (`/_nuxt/`) never reach Nitro's middleware
- `pnpm test:unit` — vitest
- `pnpm test:e2e` - playwright against `wrangler dev` with a seeded local D1 in `.wrangler/e2e` (run `pnpm build` first; `E2E_PORT` changes the port)
- `pnpm og:render` - draws the PNG of each `public/og/*.svg`; run it after changing a drawing (link previews show no SVG)
- `pnpm e2e:serve` - migrate and seed `.wrangler/e2e`, then serve the built Worker on port 3000
- The `admin` Playwright project runs its own Worker on `E2E_PORT + 2` (its own D1 in `.wrangler/e2e-admin`, dummy secrets from `tests/e2e/fixtures/admin.env`); `broken-d1` uses `E2E_PORT + 1`

## Conventions

- Components live under `app/components/{layout,landing,primitives,resume,writing}/` — pick the closest subdirectory.
- Composables under `app/composables/` — prefix with `use*`, export named functions.
- Pinia stores under `app/stores/` — default export `use*Store` factories.
- All colors and type through CSS custom properties defined in `app/assets/css/tokens.css`. Never inline colors in components.
- The default theme keeps its motion in `useParallax`, `useReveal` and `useTyping`. Other themes use the shared motion layer their own plan defines. All motion respects `prefers-reduced-motion`.
- `app/themes/shared/motion.css` is the shared motion layer for non-default themes.
- Living type keeps the command palette out, as it is default-only. Its theme switching goes through the picker.
- Shared logic belongs in composables, never in a theme's view.
- `ThemeNotice` (in `app.vue`, outside the themes) says when a picked theme is loading or could not load. Switch themes through the store's `switchTheme`, which sets it.
- The Departures board draws each character as a tile: `boardTiles.ts` splits text into words and tiles, and the `DbBoard` component (`app/themes/departures-board/components`) renders a row. Its hero lines (name, title, status) are the `board` field of the `site` row in D1.
- Live system, X-ray, Bug hunt and Query are the hands-on themes. They share `app/themes/hands-on/` (shell, inner pages, `--hw-*` tokens); each adds its home page, its error page and a **mark**, the interactive piece that `LayoutView` provides for the inner pages. Their engines (`<theme>/engine/`) are plain TypeScript without a browser. The systems that Live system draws are in `live-system/engine/scenes.ts`, found by the company in the résumé; a job without a drawing gets a plain one. Design: `docs/superpowers/specs/2026-12-30-developer-themes-design.md`.
- Portrait, Profile, One screen and Reading are the portfolio themes. They use the shell and inner pages of `app/themes/hands-on/` too; `app/themes/portfolio/` adds the time switch (`useDepth`), the career (`useCareer`, `engine/career.ts`), the work page and `portfolio.css`. A project's drawing and result line are in `portfolio/showcase.ts` by its slug; a project without them shows its technologies. Micro-animations only (300 ms at most). Design: `docs/superpowers/specs/2026-12-30-portfolio-themes-design.md`.
- Which themes visitors can choose is a site setting (`themes` in the `site` row, Admin > Site). No list means all; the site theme is always one of them (`offeredThemes`). Read the list from the theme store (`offered`), not from `THEME_IDS`. A stored theme that is no longer offered falls back to the site theme.
- `useMenuDialog` is the shared mobile menu logic (focus, Tab trap, Escape, scroll lock, focus return) for the menus of all themes but the default.
- Each theme's `tokens.css` and `fonts.css` live in `app/themes/<id>/` and are imported from that theme's `LayoutView`, so they load only for that theme. Tokens are scoped by `:root[data-theme-name="<id>"]`.
- Content lives in Cloudflare D1, not in files. It is read through `/api/content/*` (`server/utils/contentRepo.ts`). No hard-coded lists in components.
- Admin components live in `app/components/admin/`, admin utils in `app/utils/admin/`. The admin is outside the theme system: it renders no `ThemedView` (only `app/pages/admin/preview.vue` may, to frame a theme), and `tests/unit/themeBoundaries.test.ts` exempts it from the theme rules and checks that it imports no theme view.
- Drafts are rows with `status = 'draft'` (or the `draft` column of a published row); reads return published rows only.

## When adding a new page

1. Add the route to `app/pages/`. The page loads data through `/api/content/*` with `usePageData` (once, so themes don't repeat queries and a theme switch asks for nothing), sets its tags with `usePageSeo` and its 404s, then renders only `<ThemedView name="…" />` with the data as props (enforced by `tests/unit/themeBoundaries.test.ts`).
2. Add the page's view to the `default` theme in `app/themes/default/views/` and register it in `app/themes/registry.ts`. A page's view falls back to `default`, so another theme only adds the views it restyles.
3. Register the route in `app/components/layout/TheCommandPalette.vue` `routes` array.
4. Update `TheNavBar` if it belongs in top-level nav.

## Admin

- `/admin` (GitHub sign-in) lists, creates, edits, publishes and deletes content. Visitors see a publish or a delete on their next request.
- It needs five `ADMIN_*` Worker secrets (names in `.env.example`) and fails closed: any missing or invalid one makes every admin path answer 503.
- The edge cache keys on `content_version.token` in D1, which triggers replace on every write to a published column (`pnpm content:import` and direct D1 edits too), so nothing has to be purged. A new published column, a new content table or a rebuilt table needs its trigger (see `0001_content_version.sql`).
- Admin setup, secrets, going live, WAF rule, images, troubleshooting: `docs/runbooks/admin.md`.
- Database, migrations, import and backups: `docs/runbooks/content-database.md`.
