import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseEnv } from "node:util";
import { beforeAll, describe, expect, it } from "vitest";

// Checks the build output holds no local paths or admin secrets; skipped until a build has run.
const publicDir = resolve(process.cwd(), ".output/public");
const adminEnv = parseEnv(readFileSync(resolve(process.cwd(), "tests/e2e/fixtures/admin.env"), "utf8"));
const FORBIDDEN = [process.cwd(), adminEnv.ADMIN_SESSION_SECRET!];

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  });
}

// The scan goes in beforeAll: vitest still runs a skipped describe's body to collect its tests.
describe.skipIf(!existsSync(publicDir))(".output/public holds no local paths or secrets", () => {
  let all: string[] = [];
  beforeAll(() => {
    all = files(publicDir);
  });

  it.each(FORBIDDEN)("no file contains %s", (needle) => {
    const hits = all.filter((file) => readFileSync(file).includes(needle));
    expect(hits).toEqual([]);
  });
});
