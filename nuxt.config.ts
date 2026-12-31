import { readFileSync } from "node:fs";
import { copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { HEAD_SCRIPT } from "./app/themes/headScript";
import { readHeaderRule } from "./app/utils/headersFile";

const headersFile = fileURLToPath(new URL("./public/_headers", import.meta.url));
const adminErrorHandler = fileURLToPath(new URL("./server/errorHandlers/admin.ts", import.meta.url));

export default defineNuxtConfig({
  compatibilityDate: "2026-04-18",
  devtools: { enabled: true },

  modules: [
    "@pinia/nuxt",
    "@nuxtjs/mdc",
    "@nuxt/eslint",
  ],

  css: ["~/assets/css/main.css"],

  vite: {
    plugins: [tailwindcss()],
    server: {
      // Vite's own list, plus the file with the admin's keys: the dev server would hand it to any program on this computer.
      fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", ".dev.vars", ".dev.vars.*"] },
    },
  },

  app: {
    head: {
      htmlAttrs: { lang: "en" },
      title: "digitalseraph",
      meta: [
        { name: "viewport", content: "width=device-width, initial-scale=1" },
        { name: "description", content: "David Miller — engineer, builder, maker." },
      ],
      link: [
        { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
        { rel: "alternate", type: "application/rss+xml", title: "digitalseraph writing", href: "/feed.xml" },
      ],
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
    // error.vue is loaded on every page and imports the admin's error page on demand.
    // Without this, every public page would prefetch it.
    "build:manifest"(manifest) {
      for (const chunk of Object.values(manifest)) {
        chunk.dynamicImports = chunk.dynamicImports?.filter((src) => !src.startsWith("components/admin/"));
      }
    },
    // Nitro's Cloudflare preset appends rules from its own asset cache settings
    // to _headers, including a second /_nuxt/builds/* that overrides ours.
    // public/_headers is the source of truth: restore it after Nitro writes.
    "nitro:init"(nitro) {
      // Runs before Nuxt's error handler. Setting nitro.errorHandler instead would replace Nuxt's.
      nitro.options.errorHandler = [adminErrorHandler, nitro.options.errorHandler ?? []].flat();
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

  mdc: {
    // Bodies are stored already highlighted, so rendering needs no Shiki.
    highlight: false,
    // The heading anchors the file-based site rendered: links on h2 to h4 only.
    headings: { anchorLinks: { h1: false, h2: true, h3: true, h4: true, h5: false, h6: false } },
  },

  // _headers only applies to assets. Requests with no asset (404s, server routes) are
  // answered by the Worker, so it sends the same security headers, read from _headers.
  routeRules: {
    "/**": { headers: readHeaderRule(readFileSync(headersFile, "utf8"), "/*") },
    // The admin renders in the browser only. It stays behind the guard (server/middleware/20.admin-guard.ts).
    "/admin": { ssr: false },
    "/admin/**": { ssr: false },
  },

  nitro: {
    preset: "cloudflare_module",
    // Nitro reads nodejs_compat from wrangler.toml.
    // On Cloudflare's builder Nitro would write a config of its own, which `wrangler deploy` prefers: it
    // skips worker/index.mjs and adds a compatibility flag that no test runs with. wrangler.toml is the config.
    cloudflare: { nodeCompat: true, deployConfig: false },
  },
});
