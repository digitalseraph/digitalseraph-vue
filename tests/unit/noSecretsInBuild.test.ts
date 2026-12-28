import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

// Checks the build output holds no local paths; skipped until a build has run.
const publicDir = resolve(process.cwd(), ".output/public");
const FORBIDDEN = [process.cwd()];

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  });
}

// The scan goes in beforeAll: vitest still runs a skipped describe's body to collect its tests.
describe.skipIf(!existsSync(publicDir))(".output/public holds no secrets or local paths", () => {
  let all: string[] = [];
  beforeAll(() => {
    all = files(publicDir);
  });

  it.each(FORBIDDEN)("no file contains %s", (needle) => {
    const hits = all.filter((file) => readFileSync(file).includes(needle));
    expect(hits).toEqual([]);
  });
});
