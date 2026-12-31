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
- **CI** - Woodpecker and GitHub Actions (unit, E2E, build, Lighthouse CI with a11y = 100 strict)

## Develop

With Docker or Podman, nothing else to install:

```bash
docker compose up    # or: podman compose up
```

Opens at http://localhost:3000 with sample content, and updates as you edit. `docker compose restart` picks up new packages and migrations. Your data stays until `docker compose down -v`. On Windows, keep the checkout inside WSL2.

Or with Node (`.nvmrc`) and pnpm:

```bash
pnpm install
pnpm dev
```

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

Or in containers, on a copy of your code (`podman-compose` needs `--profile test` before `run`):

```bash
docker compose run --rm test          # unit tests, types, lint, build
docker compose run --rm test <file>   # only some unit tests
docker compose run --rm e2e           # the browser tests
```

## Deploy (Cloudflare Workers)

`pnpm build` writes a Worker (`.output/server`, deployed through `worker/index.mjs`) and static assets
(`[assets] directory = "./.output/public"`). Every page runs the Worker, which reads the
published content from D1 (binding `DB`, database `digitalseraph-vue-content`) and stores the
rendered page in the Cloudflare edge cache until the content changes. The Worker also sends the security headers from the
`/*` rule in `public/_headers`.

Workers Paid is required (server rendering needs more than 10 ms of CPU) and is already active.
The cache only works on the custom domain, so `wrangler.toml` turns the `workers.dev` address off.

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

R2 bucket: `digitalseraph-vue-media` (binding `MEDIA`), for images uploaded in the admin. Create it before the first
deploy that binds it (see [`docs/runbooks/admin.md`](./docs/runbooks/admin.md#going-live)).

## Continuous integration

`.woodpecker/ci.yaml` runs on a self-hosted Woodpecker for the owner's pull requests and for `master`. `.github/workflows/ci.yml` runs the same checks for everyone else's pull requests, and for all of them when the repo variable `WOODPECKER_AUTHOR` is not set. Change both files together.

| Job | Runs | Blocks on |
| --- | --- | --- |
| `unit` | `pnpm test:unit` | Any failure |
| `e2e` | Playwright chromium against `wrangler dev` on the built Worker with a seeded local D1 | Any failure |
| `build` | `pnpm build` + build output checks | Any failure |
| `lighthouse` | Route JS budget, then LHCI on the Worker (`pnpm e2e:serve`) for 7 routes, mobile form factor | Accessibility < 100 on any route |

Performance, Best Practices, and SEO audit below their thresholds as warnings but don't block.

## Content

Content lives in the D1 database, not in files: About, the site settings, the résumé, work case studies and writing posts. The Worker reads published rows through `/api/content/*`. Each row has published columns and a `draft` column; work and writing also have a `status` (`draft` or `published`).

Content is edited in the `/admin` editor (below). To load content from files into a local database instead (`--from` is required):

```bash
pnpm content:import --from <content-dir> --local
```

Migrations, the cutover import, and backups are in [`docs/runbooks/content-database.md`](./docs/runbooks/content-database.md). Frontmatter and data schemas are zod-validated in `shared/schemas`.

## Admin

`/admin` is a single-author editor behind GitHub sign-in: it creates, edits, publishes and deletes content, and uploads images to R2. It needs five Worker secrets and answers 503 on every admin path without them. Setup, going live, the WAF rule and troubleshooting: [`docs/runbooks/admin.md`](./docs/runbooks/admin.md).

To run it locally:

1. Create a separate GitHub OAuth app with the callback `http://127.0.0.1:3000/admin/auth/callback`.
2. Copy the `ADMIN_*` names from `.env.example` into `.dev.vars` (gitignored), with that app's client id and secret, your numeric GitHub user id (`gh api user --jq .id`), a verified email of yours, and a random session secret of 32 characters or more.
3. `pnpm dev --host 127.0.0.1`, then open `http://127.0.0.1:3000/admin`. Use `127.0.0.1`, not `localhost`: the callback must match the registered one. `pnpm dev` reads `.dev.vars` (it prints `Using secrets defined in .dev.vars`); a missing or invalid value shows up as a 503 and a `[admin] disabled:` line in the terminal.

The built Worker takes the same `.dev.vars`: `pnpm build`, then `pnpm e2e:serve`. Each start puts the seeded items back to the seed, so edits of those are lost; items that you created stay.

## Project structure

```
app/
├── assets/
│   ├── css/             tokens.css + main.css + prose.css (overrides @tailwindcss/typography)
│   └── shiki/           custom phosphor-green JSON theme
├── components/
│   ├── layout/          NavBar, Footer, AppLayout, CommandPalette
│   ├── landing/         HeroTerminal + 4 section teasers
│   ├── primitives/      GridBackdrop, TerminalPrompt, SectionReveal, ProjectCard, PostCard, EmailLink, PageHeader, PillLink, TagChip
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
- [`docs/runbooks/admin.md`](./docs/runbooks/admin.md) - admin editor runbook
- [`docs/bundle-slim-investigation.md`](./docs/bundle-slim-investigation.md) — the `@nuxt/content` SQLite-bundle dead-end
