import type { D1Database } from "@cloudflare/workers-types";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { migrate } from "drizzle-orm/d1/migrator";
import { createDb, type Db } from "../../server/utils/db";

/** In-memory D1 migrated with the real migrations; call `dispose()` when done. */
export async function createTestDb(): Promise<{
  db: Db;
  d1: D1Database;
  dispose(): Promise<void>;
}> {
  // Miniflare 5 dropped the flat v4 options; convert them instead of hand-writing the new shape.
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: "export default {}",
      d1Databases: { DB: "test" },
    }),
  );
  const d1 = (await mf.getD1Database("DB")) as unknown as D1Database;
  const db = createDb(d1);
  await migrate(db, { migrationsFolder: "server/db/migrations" });
  return { db, d1, dispose: () => mf.dispose() };
}
