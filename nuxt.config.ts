import { readFileSync } from "node:fs";
import { copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { HEAD_SCRIPT } from "./app/themes/headScript";
import { readSiteTheme } from "./app/themes/siteSettings";
import { readHeaderRule } from "./app/utils/headersFile";
import digitalseraphDarkRaw from "./app/assets/shiki/digitalseraph-dark.json";
// Deep-clone the raw JSON. Without this, @nuxt/content's config serialization
// (via klona) crashes with "Maximum call stack size exceeded" because Shiki
// mutates the imported module object with circular references during theme
// normalization.
const digitalseraphDark = JSON.parse(JSON.stringify(digitalseraphDarkRaw));

const STUDIO_HEADERS = { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "no-store" };

const headersFile = fileURLToPath(new URL("./public/_headers", import.meta.url));

// Build-time default theme; a bad value fails the build.
const siteTheme = readSiteTheme(
  readFileSync(fileURLToPath(new URL("./content/site.yml", import.meta.url)), "utf8"),
);

export default defineNuxtConfig({
  compatibilityDate: "2026-04-18",
  devtools: { enabled: true },

  modules: [
    "@pinia/nuxt",
    "@nuxt/content",
    "@nuxt/eslint",
    "nuxt-studio",
    // @nuxt/content's preview template (bundled into Studio's client code) carries each
    // collection source's absolute `cwd`. Studio never reads it; make it repo-relative
    // so the public output holds no local paths.
    (_options, nuxt) => {
      // @nuxt/content adds the template late (schema:resolved); patch it just before generation.
      nuxt.hook("app:templates", () => {
        const preview = nuxt.options.build.templates.find((t) => t.filename === "content/preview.mjs");
        if (!preview?.getContents || preview.getContents.name === "relativeCwd") return;
        const original = preview.getContents;
        preview.getContents = async function relativeCwd(data) {
          return (await original(data)).replaceAll(JSON.stringify(nuxt.options.rootDir).slice(1, -1) + "/", "");
        };
      });
    },
  ],

  studio: {
    route: "/_studio",
    repository: {
      provider: "github",
      owner: "digitalseraph",
      repo: "digitalseraph-vue",
      // Prerendered pages bake public config at build time, so the branch
      // must be chosen here; a runtime-only env var never reaches the client.
      branch: process.env.NUXT_PUBLIC_STUDIO_REPOSITORY_BRANCH || "master",
      rootDir: "",
      // Public repo: GitHub login asks for public_repo, not repo (all private repos).
      private: false,
    },
    git: { commit: { messagePrefix: "content:" } },
  },

  // nuxt-studio defaults media.publicUrl to the absolute path of public/ (used as an
  // fs dir by its dev image server) and ships it in the public runtime config.
  // Workers have no fs, so production builds use a site-relative value instead.
  $production: {
    studio: { media: { publicUrl: "/" } },
  },

  css: ["~/assets/css/main.css"],

  vite: {
    plugins: [tailwindcss()],
  },

  runtimeConfig: {
    public: { siteTheme },
  },

  app: {
    head: {
      htmlAttrs: { lang: "en", "data-site-theme": siteTheme, "data-theme-name": siteTheme },
      title: "digitalseraph",
      meta: [
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { name: "description", content: "David Miller — engineer, builder, maker." },
      ],
      link: [{ rel: "icon", type: "image/svg+xml", href: "/favicon.svg" }],
      script: [
        {
          // Stable string: its hash is pinned in public/_headers.
          innerHTML: HEAD_SCRIPT,
          tagPosition: "head",
        },
      ],
    },
  },

  // The Workers preset resolves "pinia" twice during prerender (pinia.mjs for
  // @pinia/nuxt, pinia.prod.cjs for app stores); bundling it gives one copy.
  build: { transpile: ["pinia"] },

  hooks: {
    // Nitro's Cloudflare preset appends rules from its own asset cache settings
    // to _headers, including a second /_nuxt/builds/* that overrides ours.
    // public/_headers is the source of truth: restore it after Nitro writes.
    "nitro:init"(nitro) {
      // compiled also fires on every dev rebundle, when there is no .output to write to.
      if (nitro.options.dev) return;
      nitro.hooks.hook("compiled", async () => {
        await copyFile(headersFile, `${nitro.options.output.publicDir}/_headers`);
      });
    },
  },

  typescript: {
    strict: true,
    typeCheck: false,
  },

  content: {
    // Node 22+ has a built-in sqlite module; use it so @nuxt/content
    // does not require the optional better-sqlite3 native dep.
    experimental: { sqliteConnector: "native" },
    build: {
      markdown: {
        // Off: it copies the first paragraph into a `description` field, which nothing
        // here reads but Studio writes into the frontmatter on every save. Every file
        // sets its title in frontmatter, so the derived title is not needed either.
        contentHeading: false,
        highlight: {
          // @nuxt/content 3.13 requires the multi-theme object shape for the
          // `theme` option even when you only ship one theme. A flat
          // `theme: digitalseraphDark` fails schema validation — it iterates
          // the theme's keys via Object.entries and tries to resolve each
          // value as a bundled Shiki theme name.
          theme: { default: digitalseraphDark },
          langs: [
            "ts",
            "js",
            "vue",
            "bash",
            "shell",
            "css",
            "html",
            "json",
            "yaml",
            "md",
            "diff",
          ],
        },
      },
    },
  },

  // _headers only applies to assets. Requests with no asset (404s, server routes) are
  // answered by the Worker, so it sends the same security headers, read from _headers.
  routeRules: {
    "/**": { headers: readHeaderRule(readFileSync(headersFile, "utf8"), "/*") },
    // Studio is not for search engines, and its responses (session JSON with the
    // GitHub token) must not be cached. Merged with the headers above.
    "/_studio": { headers: STUDIO_HEADERS },
    "/_studio/**": { headers: STUDIO_HEADERS },
    "/__nuxt_studio/**": { headers: STUDIO_HEADERS },
  },

  nitro: {
    preset: "cloudflare_module",
    // Nitro reads nodejs_compat from wrangler.toml; without it node:crypto is an
    // unenv stub and @nuxt/content's D1 queries fail on createHash.
    cloudflare: { nodeCompat: true },
    prerender: {
      crawlLinks: true,
      // 404.html is the assets 404 page (not_found_handling = "404-page").
      routes: ["/", "/404.html", "/feed.xml", "/sitemap.xml"],
      // Studio's routes are server-rendered by the Worker, never prerendered.
      ignore: ["/_studio", "/__nuxt_studio"],
    },
  },
});
