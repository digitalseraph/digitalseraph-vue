# Nuxt Studio on Cloudflare Workers - spike findings

Date: 2026-12-27. Plan: `docs/superpowers/plans/2026-12-27-admin-studio.md`, Task 1.
Spike branch: `spike/studio-workers` (never merged). Throwaway Worker `digitalseraph-vue-studio-spike` with its own D1 database, test branch `studio-spike` on GitHub.

**Result: PASS.** Login, edit, commit and content queries all work on a real Worker. The plan can continue with Task 2, carrying the config fixes and open items below.

## Checklist

| Item | Result | Notes |
|---|---|---|
| `pnpm build` on `cloudflare_module` | Pass | Needs `build.transpile: ["pinia"]` and `/404.html` in the prerender routes |
| Prerendered pages served from assets | Pass | `/`, `/work/01-jump`, `/writing` 200; `/nope` 404 page |
| Client navigation uses payloads only | Pass | No content API calls on client navigation |
| Content queries from D1 | Pass | @nuxt/content fills the empty D1 database on first request, no manual step |
| `/_studio` reaches the Worker in a browser | Pass | Needs `run_worker_first` (accepted on deploy) |
| GitHub login (moderator email) | Pass, with a defect | See "Double sign-in" below |
| Edit a page and publish | Pass | Commit `content: test` on `studio-spike` |
| Commit lands on the configured branch | Pass after a fix | See "Branch is fixed at build time" below |
| Edit `site.yml` `board.status` | Not tested | `studio-spike` branch was cut from an older `master` without `site.yml` |
| Edit a draft post | Not tested | Same reason: no `_drafts` on that branch |
| Image upload lands in `public/` | Not tested | Skipped by David |
| Second GitHub account refused | Not tested | Skipped by David; the code path is a plain email check against `moderators` |
| No local paths in public output | Pass after a fix | See "Local paths" below |

## Working config

`nuxt.config.ts` (additions over the static build):

```ts
modules: [/* existing */, "nuxt-studio"],

studio: {
  route: "/_studio",
  repository: {
    provider: "github",
    owner: "digitalseraph",
    repo: "digitalseraph-vue",
    // Prerendered pages bake public config at build time.
    branch: process.env.NUXT_PUBLIC_STUDIO_REPOSITORY_BRANCH || "master",
    rootDir: "",
    private: false, // public repo: OAuth asks for public_repo, not repo
  },
  git: { commit: { messagePrefix: "content:" } },
},

$production: { studio: { media: { publicUrl: "/" } } },

// Workers preset resolves "pinia" twice during prerender; bundling gives one copy.
build: { transpile: ["pinia"] },

nitro: {
  preset: "cloudflare_module",
  cloudflare: { nodeCompat: true },
  prerender: { crawlLinks: true, routes: ["/", "/404.html", "/feed.xml", "/sitemap.xml"] },
},
```

Plus an inline module that strips the repo root from @nuxt/content's `content/preview.mjs` template `cwd` values (an `app:templates` hook wrapping that template's `getContents`).

Wrangler config:

```toml
compatibility_flags = ["nodejs_compat"]
main = "./.output/server/index.mjs"

[assets]
directory = "./.output/public"
binding = "ASSETS"
html_handling = "drop-trailing-slash"
not_found_handling = "404-page"
run_worker_first = ["/_studio", "/_studio/*", "/__nuxt_studio/*"]

[[d1_databases]]
binding = "DB"
```

- D1: yes, binding `DB`. No `content.database` key is needed: @nuxt/content switches to D1 with binding `DB` on the Cloudflare presets by itself.
- Nitro output: server entry `.output/server/index.mjs` (+ `chunks/`), assets `.output/public`. Nitro writes no wrangler config. Studio's app is static under `.output/public/_studio-app/<version>/` (5.3 MB).
- Secrets at runtime: `NUXT_STUDIO_AUTH_GITHUB_CLIENT_ID`, `NUXT_STUDIO_AUTH_GITHUB_CLIENT_SECRET`, `NUXT_STUDIO_AUTH_GITHUB_MODERATORS`. The build warns about missing auth even when they are set at runtime; the warning can be ignored.

## Findings that contradict or extend the spec

1. **Branch is fixed at build time.** The plan expected `NUXT_PUBLIC_STUDIO_REPOSITORY_BRANCH` as a runtime var. Prerendered pages embed the public runtime config, so a Worker var never reaches the Studio client. The first publish went to `master` (reverted in `1b082d7`). Read the env var in `nuxt.config.ts` at build time, as above.
2. **Double sign-in.** Every login sent the GitHub callback twice in the same second, each with its own code. GitHub answered `429 Too Many Requests` on `POST /login/oauth/access_token` for one or both, and after a few tries refused all logins for a while. Clearing browser data let a later attempt through. Cause not found yet; find it before production (Task 3).
3. **Studio rewrites frontmatter on every save.** Keys are sorted A-Z, inline arrays become block lists, and a `description` field is added from the first paragraph. Decide in Task 3 whether to accept this or declare `description` in the collection schemas.
4. **Commit trailer.** Studio adds `Co-authored-by: Nuxt Studio <noreply@nuxt.studio>` to every commit.
5. **Frontmatter not visible by default.** Fields like `summary` were not visible in the editor during the test. Task 3's `.describe()` work should confirm where Studio shows schema fields.
6. **Local paths.** Fixed for public output (Studio's `media.publicUrl` and @nuxt/content's preview `cwd`). The server bundle still holds absolute paths (`localDatabase.filename`, component-meta `declarationPath`); no response showed them. Keep a grep test on public output and real responses.
7. **Node compat.** Nitro reads the root `wrangler.toml` to detect `nodejs_compat`. Without it every server route fails (`crypto.createHash is not implemented`). Task 2's real `wrangler.toml` needs the flag.
8. **Hydration mismatch on `/`.** Comes from the Workers build, not Studio (it remains with Studio removed). The static build does not have it. Find the cause in Task 2.
9. **Headers.** Nitro appends its own `_headers` rules, including a second `/_nuxt/builds/*` rule that conflicts with ours. Decide which wins in Task 2.
10. **Bundle.** Studio adds about 9 KB gzip to the home page entry. Check with the real budget test; consider loading Studio's client plugin only on `/_studio`.

## Open questions

- Should `/__nuxt_content/*/query` stay public? The site does not use it on the client.
- Cold start of the first D1-filling request on production: measure after Task 2.
- CSP for `/_studio` (Studio loads its own app and talks to the GitHub API).
