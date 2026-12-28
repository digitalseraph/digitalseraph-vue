# digitalseraph-vue

Personal site for David Miller — [digitalseraph.com](https://digitalseraph.com).

A neo-tech terminal aesthetic over a Nuxt 4 app rendered by a Cloudflare Worker: custom phosphor-green Shiki syntax theme, self-hosted type, token-driven dual-theme support, an interactive résumé terminal, a writing pipeline with staggered reveal and prev/next navigation, and a full CI pipeline gating accessibility strictly.

## Stack

- **Framework** — Nuxt 4 + Vue 3, TypeScript strict
- **Styling** — Tailwind CSS v4, `@tailwindcss/typography`, custom design tokens in CSS variables
- **State** — Pinia (`theme` store with persistence; `motion` store with `prefers-reduced-motion`)
- **Content** - Cloudflare D1 (Drizzle), served through `/api/content/*`, zod-validated schemas
- **Syntax highlighting** — custom phosphor-green Shiki theme
- **Motion** — the project's own composables (`useScrollY`, `useParallax`, `useReveal`, `useTyping`)
- **Testing** — Vitest (unit + component via `mountSuspended`), Playwright (E2E)
- **Deploy** - Cloudflare Workers (Nitro `cloudflare_module`) rendering pages from D1 with an edge cache, via `wrangler.toml`
- **CI** - GitHub Actions (unit, E2E, build, Lighthouse CI with a11y = 100 strict)

## Develop

```bash
pnpm install
pnpm dev
```

Opens at http://localhost:3000.

## Build

```bash
pnpm build   # Worker in .output/server, static assets in .output/public
```

## Tests

```bash
pnpm test:unit      # vitest: unit + component tests
pnpm test:coverage  # vitest with coverage thresholds
pnpm test:e2e       # playwright against `wrangler dev` with a seeded local D1 (run `pnpm build` first)
```

## Deploy (Cloudflare Workers)

`pnpm build` writes a Worker (`main = "./.output/server/index.mjs"`) and static assets
(`[assets] directory = "./.output/public"`). Every page runs the Worker, which reads the
published content from D1 (binding `DB`, database `digitalseraph-vue-content`) and stores the
rendered page in the Cloudflare edge cache. The Worker also sends the security headers from the
`/*` rule in `public/_headers`.

Workers Paid is required (server rendering needs more than 10 ms of CPU) and is already active.
The cache only works on the custom domain, not on `workers.dev`.

Run the built Worker locally with a seeded local D1 (no Cloudflare account needed):

```bash
pnpm build
pnpm e2e:serve
```

### Current Cloudflare setup (manual)

Production deploys from `master` through the Cloudflare Workers Git integration, set up in
the dashboard:

1. Workers → Create application → Connect to Git → pick the `digitalseraph-vue` repo
2. Build command: `pnpm install && pnpm build`
3. Deploy command: `pnpm dlx wrangler deploy` (or leave blank to use `wrangler.toml`)
4. Root directory: repo root (no sub-path)

Custom Domains: `digitalseraph.com` and `www.digitalseraph.com`.

## Continuous integration

`.github/workflows/ci.yml` runs on every PR and push to `master`:

| Job | Runs | Blocks on |
| --- | --- | --- |
| `unit` | `pnpm test:unit` | Any failure |
| `e2e` | Playwright chromium against `wrangler dev` on the built Worker with a seeded local D1 | Any failure |
| `build` | `pnpm build` + build output checks | Any failure |
| `lighthouse` | Route JS budget, then LHCI on the Worker (`pnpm e2e:serve`) for 7 routes, mobile form factor | Accessibility < 100 on any route |

Performance, Best Practices, and SEO audit below their thresholds as warnings but don't block.

## Content

Content lives in the D1 database, not in files: About, the site settings, the résumé, work case studies and writing posts. The Worker reads published rows through `/api/content/*`. Each row has published columns and a `draft` column; work and writing also have a `status` (`draft` or `published`).

Content editing returns with the custom admin (plan 2). Until then, load content with the import script (`--from` is required):

```bash
pnpm content:import --from <content-dir> --local
```

Migrations, the cutover import, backups, secrets and the WAF rule are in [`docs/runbooks/content-database.md`](./docs/runbooks/content-database.md). Frontmatter and data schemas are zod-validated in `shared/schemas`.

## Project structure

```
app/
├── assets/
│   ├── css/             tokens.css + main.css + prose.css (overrides @tailwindcss/typography)
│   └── shiki/           custom phosphor-green JSON theme
├── components/
│   ├── layout/          NavBar, Footer, AppLayout, CommandPalette
│   ├── landing/         HeroTerminal + 4 section teasers
│   ├── primitives/      GridBackdrop, TerminalPrompt, SectionReveal, ProjectCard, PostCard, CopyInline, PillLink, TagChip
│   ├── resume/          Terminal + Sidebar + Buffer + Prompt + PrintView + 6 output renderers
│   └── writing/         PostMetaHeader, PostMetaTags, PostNav
├── composables/         useScrollY, useParallax, useReveal, useTyping, useKeyboard, useResume
├── pages/               file-based routing: /, /about, /contact, /work, /work/[slug], /writing, /writing/[slug], /resume
├── stores/              theme (persisted), motion (reduced-motion detection)
├── types/               Resume, PostRef
└── utils/               resumeDispatcher, resumeDate, postNav, readingTime, postDate, slug
```

## Documentation

- [`CHANGELOG.md`](./CHANGELOG.md) — dated log of everything that's shipped
- [`docs/session-log.md`](./docs/session-log.md) — narrative of design decisions + the *why* behind key choices
- [`docs/superpowers/specs/`](./docs/superpowers/specs/) — design specs (4 plans so far)
- [`docs/superpowers/plans/`](./docs/superpowers/plans/) — implementation plans
- [`docs/runbooks/content-database.md`](./docs/runbooks/content-database.md) - D1 content runbook
- [`docs/bundle-slim-investigation.md`](./docs/bundle-slim-investigation.md) — the `@nuxt/content` SQLite-bundle dead-end
