import { defineConfig } from "@playwright/test";

// E2E_TARGET=worker runs the `worker` project against `wrangler dev` (the built
// Worker); the default run serves the prerendered output statically.
const isWorker = process.env.E2E_TARGET === "worker";
// Override with E2E_PORT when the port is taken by another server.
const port = Number(process.env.E2E_PORT ?? (isWorker ? 3200 : 3000));

// Worker runs: one `wrangler dev` server on the built Worker.
const workerServer = {
  command: `pnpm exec wrangler dev --port ${port} --inspector-port ${port + 6000}`,
  url: `http://localhost:${port}`,
  cwd: "../..", // repo root, so .output and wrangler.toml resolve
  reuseExistingServer: !process.env.CI,
  timeout: 60_000,
};

export default defineConfig({
  testDir: ".",
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${port}`,
    // Every visitor starts on the default (terminal) theme, so the suite does not depend on the
    // site default in content/site.yml. Specs about the site default
    // start empty (see themeSwitch.spec.ts); theme specs set their own theme.
    storageState: {
      cookies: [],
      origins: [{ origin: `http://localhost:${port}`, localStorage: [{ name: "ds-theme-name", value: "default" }] }],
    },
    // Playwright defaults to light; the site is dark-first when no preference is stored.
    colorScheme: "dark",
    trace: "retain-on-failure",
  },
  // Both serve the build: run `pnpm build` first (CI downloads the artifact).
  webServer: isWorker
    ? workerServer
    : {
        command: `pnpm exec serve .output/public -l ${port}`,
        url: `http://localhost:${port}`,
        cwd: "../..", // repo root, so .output resolves
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
      },
  retries: process.env.CI ? 2 : 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  projects: isWorker
    ? [{ name: "worker", use: { browserName: "chromium" }, testMatch: ["worker.spec.ts", "hydration.spec.ts"] }]
    : [{ name: "chromium", use: { browserName: "chromium" }, testIgnore: ["worker.spec.ts"] }],
});
