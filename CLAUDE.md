# CLAUDE.md — digitalseraph-vue

## Commands

- `pnpm dev` — local dev server (http://localhost:3000)
- `pnpm generate` — static build to `.output/public`
- `pnpm test:unit` — vitest
- `pnpm test:e2e` — playwright

## Conventions

- Components live under `app/components/{layout,landing,primitives,resume,writing}/` — pick the closest subdirectory.
- Composables under `app/composables/` — prefix with `use*`, export named functions.
- Pinia stores under `app/stores/` — default export `use*Store` factories.
- All colors and type through CSS custom properties defined in `app/assets/css/tokens.css`. Never inline colors in components.
- The default theme keeps its motion in `useParallax`, `useReveal` and `useTyping`. Other themes use the shared motion layer their own plan defines. All motion respects `prefers-reduced-motion`.
- Content is the source of truth for work/writing/about/resume. No hard-coded lists in components.
- Draft posts go in `content/writing/_drafts/` (with `draft: true`); production builds exclude that folder from the collection.

## When adding a new page

1. Add the route to `app/pages/`. The page loads data, sets SEO and 404s, then renders only `<ThemedView name="…" />` (enforced by `tests/unit/themeBoundaries.test.ts`).
2. Add the page's view to every theme in `app/themes/<id>/views/` and register it in `app/themes/registry.ts`.
3. Register the route in `app/components/layout/TheCommandPalette.vue` `routes` array.
4. Update `TheNavBar` if it belongs in top-level nav.
