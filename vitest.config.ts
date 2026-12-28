import { defineVitestConfig } from "@nuxt/test-utils/config";

export default defineVitestConfig({
  test: {
    environment: "happy-dom",
    include: [
      "tests/unit/**/*.test.ts",
      "tests/component/**/*.test.ts",
    ],
    coverage: {
      provider: "v8",
      // Components are covered by e2e tests, not these thresholds
      include: ["app/utils/**", "server/utils/**", "app/composables/**", "app/stores/**"],
      thresholds: { lines: 80, functions: 80, branches: 75, statements: 80 },
    },
  },
});
