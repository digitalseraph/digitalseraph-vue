import type { D1Database } from "@cloudflare/workers-types";
import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import { createError, type H3Event } from "h3";
import * as schema from "../db/schema";

export type Db = DrizzleD1Database<typeof schema>;

export const createDb = (d1: D1Database): Db => drizzle(d1, { schema });

/** The request's D1 database, from the Cloudflare `DB` binding. */
export function useDb(event: H3Event): Db {
  const d1 = event.context.cloudflare?.env?.DB as D1Database | undefined;
  if (!d1) throw createError({ statusCode: 500, statusMessage: "D1 binding DB is missing" });
  return createDb(d1);
}
