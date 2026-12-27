import { defineConfig } from "@playwright/test";

// Override with E2E_PORT when 3000 is taken by another server.
const port = Number(process.env.E2E_PORT ?? 3000);

export default defineConfig({
  testDir: ".",
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${port}`,
    // Playwright defaults to light; the site is dark-first when no preference is stored.
    colorScheme: "dark",
    trace: "retain-on-failure",
  },
  webServer: {
    // Serves the static build: run `pnpm generate` first (CI downloads the artifact).
    command: `pnpm exec serve .output/public -l ${port}`,
    url: `http://localhost:${port}`,
    cwd: "../..", // repo root, so .output/public resolves
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
  retries: process.env.CI ? 2 : 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
  ],
});
