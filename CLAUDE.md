# CLAUDE.md — digitalseraph-vue

## Commands

- `pnpm dev` — local dev server (http://localhost:3000)
- `pnpm build` - production build (Nitro `cloudflare_module`): Worker in `.output/server`, prerendered pages in `.output/public`
- `pnpm test:unit` — vitest
- `pnpm test:e2e` - playwright against `.output/public` served statically
- `pnpm test:e2e:worker` - playwright `worker` project against `wrangler dev`

## Conventions

- Components live under `app/components/{layout,landing,primitives,resume,writing}/` — pick the closest subdirectory.
- Composables under `app/composables/` — prefix with `use*`, export named functions.
- Pinia stores under `app/stores/` — default export `use*Store` factories.
- All colors and type through CSS custom properties defined in `app/assets/css/tokens.css`. Never inline colors in components.
- The default theme keeps its motion in `useParallax`, `useReveal` and `useTyping`. Other themes use the shared motion layer their own plan defines. All motion respects `prefers-reduced-motion`.
- `app/themes/shared/motion.css` is the shared motion layer for non-default themes.
- Living type keeps the command palette out, as it is default-only. Its theme switching goes through the picker.
- Shared logic belongs in composables, never in a theme's view.
- The Departures board draws each character as a tile: `boardTiles.ts` splits text into words and tiles, and the `DbBoard` component (`app/themes/departures-board/components`) renders a row. Its hero lines (name, title, status) are edited in `content/site.yml` under `board`.
- `useMenuDialog` is the shared mobile menu logic (focus, Tab trap, Escape, scroll lock, focus return) for the Living type and Departures board menus.
- Each theme's `tokens.css` and `fonts.css` live in `app/themes/<id>/` and are imported from that theme's `LayoutView`, so they load only for that theme. Tokens are scoped by `:root[data-theme-name="<id>"]`.
- Content is the source of truth for work/writing/about/resume. No hard-coded lists in components.
- Draft posts go in `content/writing/_drafts/` (with `draft: true`); production builds exclude that folder from the collection.

## When adding a new page

1. Add the route to `app/pages/`. The page loads data (once, so themes don't repeat queries), sets SEO and 404s, then renders only `<ThemedView name="…" />` with the data as props (enforced by `tests/unit/themeBoundaries.test.ts`).
2. Add the page's view to the `default` theme in `app/themes/default/views/` and register it in `app/themes/registry.ts`. A page's view falls back to `default`, so another theme only adds the views it restyles.
3. Register the route in `app/components/layout/TheCommandPalette.vue` `routes` array.
4. Update `TheNavBar` if it belongs in top-level nav.

## Admin

- Content is editable in the browser with Nuxt Studio at `/_studio`. Production setup and troubleshooting: `docs/runbooks/studio-production.md`.
- The guard (`server/utils/studioGuard.ts`) fails closed: `/_studio` returns 503 unless all four Worker secrets are set (GitHub client ID, client secret, moderators, session secret).
- Drafts in `content/writing/_drafts/` are not shown in Studio; edit them in the repo.
