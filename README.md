# digitalseraph-vue

Personal site for David Miller — [digitalseraph.com](https://digitalseraph.com).

A neo-tech terminal aesthetic over a prerendered Nuxt 4 SPA: custom phosphor-green Shiki syntax theme, self-hosted type, token-driven dual-theme support, an interactive résumé terminal, a writing pipeline with staggered reveal and prev/next navigation, and a full CI pipeline gating accessibility strictly.

## Stack

- **Framework** — Nuxt 4 + Vue 3, TypeScript strict
- **Styling** — Tailwind CSS v4, `@tailwindcss/typography`, custom design tokens in CSS variables
- **State** — Pinia (`theme` store with persistence; `motion` store with `prefers-reduced-motion`)
- **Content** — `@nuxt/content` v3 with `data` + `page` collections, zod-validated schemas
- **Syntax highlighting** — custom phosphor-green Shiki theme
- **Motion** — the project's own composables (`useScrollY`, `useParallax`, `useReveal`, `useTyping`)
- **Testing** — Vitest (unit + component via `mountSuspended`), Playwright (E2E)
- **Deploy** — Cloudflare Workers (Nitro `cloudflare_module`) with prerendered pages as static assets, via `wrangler.toml`
- **CI** — GitHub Actions (unit, E2E, static build, Lighthouse CI with a11y = 100 strict)

## Develop

```bash
pnpm install
pnpm dev
```

Opens at http://localhost:3000.

## Build

```bash
pnpm build   # Worker in .output/server, prerendered pages in .output/public
```

## Tests

```bash
pnpm test:unit   # vitest: 49 unit + 4 component tests
pnpm test:e2e    # playwright: 14 E2E scenarios across smoke + résumé terminal
```

## Deploy (Cloudflare Workers)

> **Do not deploy this build to production yet.** `wrangler.toml` binds D1 as `DB` with a
> placeholder `database_id`. Production deploys wait for the Studio production runbook
> (`docs/runbooks/studio-production.md`), which creates the database,
> fills in the id and switches the Cloudflare build to `pnpm build`.

`pnpm build` writes a Worker (`main = "./.output/server/index.mjs"`) and the prerendered
site (`[assets] directory = "./.output/public"`). Prerendered pages are served as assets
without running the Worker; requests with no asset (404s, @nuxt/content queries) run the
Worker, which sends the same security headers as the `/*` rule in `public/_headers`.

Run the built Worker locally (local D1, no Cloudflare account needed):

```bash
pnpm build
pnpm exec wrangler dev --port 3200
```

### Current Cloudflare setup (manual)

Production deploys from `master` through the Cloudflare Workers Git integration, set up in
the dashboard as below for the old static build. The runbook above changes the build command;
until then a deploy of this config fails or binds the placeholder D1 id.

1. Workers → Create application → Connect to Git → pick the `digitalseraph-vue` repo
2. Build command: `pnpm install && pnpm generate`
3. Deploy command: `pnpm dlx wrangler deploy` (or leave blank to use `wrangler.toml`)
4. Root directory: repo root (no sub-path)

Custom Domains: `digitalseraph.com` and `www.digitalseraph.com`.

## Continuous integration

`.github/workflows/ci.yml` runs on every PR and push to `master`:

| Job | Runs | Blocks on |
| --- | --- | --- |
| `unit` | `pnpm test:unit` (53 tests) | Any failure |
| `e2e` | Playwright chromium against `.output/public` served statically | Any failure |
| `e2e-worker` | Playwright `worker` project against `wrangler dev` | Any failure |
| `build` | `pnpm build` + route JS budget + build output checks | Any failure or overshoot |
| `lighthouse` | LHCI on 6 audited routes, mobile form factor | Accessibility < 100 on any route |

Performance, Best Practices, and SEO audit below their thresholds as warnings but don't block.

## Content layout

- `content/about.md` — About page copy
- `content/resume.yml` — Résumé data powering both the interactive terminal and the print view
- `content/work/*.md` — Project case studies (5 real entries as of this writing)
- `content/writing/*.md` — Blog posts. Drafts go in `content/writing/_drafts/` (`draft: true`); production builds exclude them entirely

Edit content in the browser with Nuxt Studio at `/_studio` (GitHub sign-in, commits to `master`). Setup: `docs/runbooks/studio-production.md`.

Frontmatter schemas are zod-validated in `content.config.ts` — typos fail the build.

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
- [`docs/bundle-slim-investigation.md`](./docs/bundle-slim-investigation.md) — the `@nuxt/content` SQLite-bundle dead-end
