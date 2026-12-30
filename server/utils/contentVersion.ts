import type { D1Database } from "@cloudflare/workers-types";

/** The last version this Worker instance has read. */
let lastKnown: string | undefined;

/**
 * The token of the published content (see `contentVersion` in the schema). When the database does not answer it is
 * the last known one, so stored pages are still served; undefined when none was ever read.
 */
export async function getContentVersion(d1: D1Database | undefined): Promise<string | undefined> {
  try {
    const token = await d1?.prepare("SELECT token FROM content_version WHERE id = 1").first<string>("token");
    if (token) lastKnown = token;
  } catch (error) {
    console.error("[content-version] read failed:", error instanceof Error ? error.message : "unknown error");
  }
  return lastKnown;
}

/** For tests. */
export function resetContentVersion(): void {
  lastKnown = undefined;
}
