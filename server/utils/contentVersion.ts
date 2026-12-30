import type { D1Database } from "@cloudflare/workers-types";

/** The last version this Worker instance has read. */
let lastKnown: string | undefined;

/**
 * The token of the published content (see `contentVersion` in the schema); undefined when there is none, and then
 * nothing is cached. While the database does not answer it is the last known one, so stored pages are still served.
 * But when it answers that the token is gone, as after a restore to before migration 0001, the last one is wrong.
 */
export async function getContentVersion(d1: D1Database | undefined): Promise<string | undefined> {
  if (!d1) return lastKnown;
  try {
    lastKnown = (await d1.prepare("SELECT token FROM content_version WHERE id = 1").first<string>("token")) ?? undefined;
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error";
    console.error("[content-version] read failed:", message);
    if (message.includes("no such table")) lastKnown = undefined;
  }
  return lastKnown;
}

/** For tests. */
export function resetContentVersion(): void {
  lastKnown = undefined;
}
