// One-time import of a content directory into D1. Usage: pnpm content:import --from <dir> (--local | --remote --yes | --out <file>)
import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { readContentDir, toImportSql } from "./importSql";

const USAGE = "usage: content:import --from <dir> (--local | --remote --yes | --out <file>)";
const SQL_FILE = ".wrangler/import/content.sql";
const EXIT = { ok: 0, failure: 1, usage: 2, refused: 4 } as const;

function fail(message: string, code: number): never {
  console.error(message);
  process.exit(code);
}

const { values } = (() => {
  try {
    return parseArgs({
      options: {
        from: { type: "string" },
        local: { type: "boolean", default: false },
        remote: { type: "boolean", default: false },
        out: { type: "string" },
        yes: { type: "boolean", default: false },
      },
    });
  } catch (error) {
    return fail(`${(error as Error).message}\n${USAGE}`, EXIT.usage);
  }
})();

if (!values.from) fail(`--from <dir> is required.\n${USAGE}`, EXIT.usage);
if ([values.local, values.remote, values.out !== undefined].filter(Boolean).length !== 1) {
  fail(`Pass exactly one of --local, --remote, --out.\n${USAGE}`, EXIT.usage);
}
if (values.remote && !values.yes) {
  fail("Refusing to write to the remote database without --yes.", EXIT.refused);
}

try {
  const rows = await readContentDir(values.from);
  const counts = rows.reduce<Record<string, number>>((acc, { table }) => ({ ...acc, [table]: (acc[table] ?? 0) + 1 }), {});
  const file = values.out ?? SQL_FILE;
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, toImportSql(rows));
  console.error(`Wrote ${file}: ${JSON.stringify(counts)}`);

  if (values.out === undefined) {
    const target = values.remote ? "--remote" : "--local";
    const run = spawnSync("pnpm", ["exec", "wrangler", "d1", "execute", "DB", target, "--file", file], { stdio: "inherit" });
    if (run.status !== 0) fail("wrangler d1 execute failed.", EXIT.failure);
  }
} catch (error) {
  fail((error as Error).message, EXIT.failure);
}
