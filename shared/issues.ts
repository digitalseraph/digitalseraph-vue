import type { z } from "zod";
import type { Issue } from "./types/admin";

/** Zod issues in the shape the editor shows under its fields. */
export function toIssues(issues: readonly z.core.$ZodIssue[]): Issue[] {
  return issues.map((i) => ({
    path: i.path.map((p) => (typeof p === "number" ? p : String(p))),
    message: i.message,
  }));
}
