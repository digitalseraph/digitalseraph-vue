import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const dockerfile = read("docker/dev.Dockerfile");
const pkg = JSON.parse(read("package.json")) as { packageManager: string };

it("containers use the project's Node, pnpm and Playwright versions", () => {
  const playwright = /'@playwright\/test@([\d.]+)':/.exec(read("pnpm-lock.yaml"))?.[1];
  expect(dockerfile).toContain(`node:${read(".nvmrc").trim()}-`);
  expect(dockerfile).toContain(`playwright:v${playwright}-`);
  expect(dockerfile.match(/pnpm@[\d.]+/g)).toEqual([pkg.packageManager, pkg.packageManager]);
});
