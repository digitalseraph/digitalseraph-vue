import { defineConfig } from "@playwright/test";

// Override with E2E_PORT when the port is taken by another server.
const port = Number(process.env.E2E_PORT ?? 3000);
// The broken-d1 project's Worker, on a D1 with the work and site tables dropped (pnpm e2e:db:broken).
const brokenPort = port + 1;
// The admin project's Worker: its own D1, and the dummy admin config in fixtures/admin.env.
const adminPort = port + 2;

export default defineConfig({
  testDir: ".",
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${port}`,
    // Every visitor starts on the default (terminal) theme, so the suite does not depend on the
    // site default in D1 (the seed's site row). Specs about the site default
    // start empty (see themeSwitch.spec.ts); theme specs set their own theme.
    storageState: {
      cookies: [],
      origins: [{ origin: `http://localhost:${port}`, localStorage: [{ name: "ds-theme-name", value: "default" }] }],
    },
    // Playwright defaults to light; the site is dark-first when no preference is stored.
    colorScheme: "dark",
    trace: "retain-on-failure",
  },
  // Runs the built Worker (`pnpm build` first; CI downloads the artifact) with a freshly
  // migrated and seeded local D1 in .wrangler/e2e.
  webServer: [
    {
      // .env.example has every name with no value, so this server has no admin config even when
      // .dev.vars does: admin/guard.spec.ts uses it to check that the admin fails closed.
      command: `pnpm e2e:db && pnpm exec wrangler dev --port ${port} --persist-to .wrangler/e2e --env-file .env.example`,
      url: `http://localhost:${port}`,
      cwd: "../..", // repo root, so .output and wrangler.toml resolve
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: `pnpm e2e:db:broken && pnpm exec wrangler dev --port ${brokenPort} --persist-to .wrangler/e2e-broken`,
      url: `http://localhost:${brokenPort}`,
      cwd: "../..",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: `pnpm e2e:db:admin && pnpm exec wrangler dev --port ${adminPort} --persist-to .wrangler/e2e-admin --env-file tests/e2e/fixtures/admin.env`,
      url: `http://localhost:${adminPort}`,
      cwd: "../..",
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
  retries: process.env.CI ? 2 : 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  projects: [
    { name: "chromium", use: { browserName: "chromium" }, testIgnore: ["brokenD1.spec.ts", "admin/**"] },
    {
      name: "broken-d1",
      use: { browserName: "chromium", baseURL: `http://localhost:${brokenPort}` },
      testMatch: "brokenD1.spec.ts",
    },
    {
      name: "admin",
      use: { browserName: "chromium", baseURL: `http://localhost:${adminPort}` },
      testMatch: "admin/**/*.spec.ts",
    },
  ],
});
