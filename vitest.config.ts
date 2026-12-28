import { defineVitestProject } from "@nuxt/test-utils/config";
import { defineConfig } from "vitest/config";

// Nitro's Cloudflare preset puts "browser" and other edge conditions on the Node
// worker, so `ws` (used by Miniflare) resolves to its browser build. The server
// project resets them to plain Node conditions.
const nodeConditions = {
  name: "server-tests:node-conditions",
  configResolved(config: { ssr: { resolve: { conditions?: string[] } } }) {
    config.ssr.resolve.conditions = ["node", "module-sync", "default"];
  },
};

export default defineConfig({
  test: {
    coverage: {
      provider: "v8",
      // Components are covered by e2e tests, not these thresholds
      include: ["app/utils/**", "server/utils/**", "server/db/*.ts", "app/composables/**", "app/stores/**"],
      thresholds: { lines: 80, functions: 80, branches: 75, statements: 80 },
    },
    projects: [
      await defineVitestProject({
        test: {
          name: "app",
          environment: "happy-dom",
          include: ["tests/unit/**/*.test.ts", "tests/component/**/*.test.ts"],
        },
      }),
      await defineVitestProject({
        plugins: [nodeConditions],
        test: {
          name: "server",
          environment: "node",
          include: ["tests/server/**/*.test.ts"],
        },
      }),
    ],
  },
});
