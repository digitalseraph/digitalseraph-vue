import { getQuery, readBody, setResponseStatus, type H3Event } from "h3";
import { z } from "zod";
import type { Issue } from "../../shared/types/admin";

export const MAX_BODY_MD = 200_000;
/** Length of `data` as JSON; a form's fields stay far below it. */
export const MAX_DATA_CHARS = 200_000;

/** A stamp as the editor holds it: milliseconds, or null when there is none yet. */
const stamp = z.number().int().nonnegative().nullable();

export const saveDraftBodySchema = z.strictObject({
  data: z
    .record(z.string(), z.unknown())
    .refine((data) => JSON.stringify(data).length <= MAX_DATA_CHARS, `data is over ${MAX_DATA_CHARS} characters`),
  bodyMd: z.string().max(MAX_BODY_MD).optional(),
  base: stamp,
  basePublishedAt: stamp,
});

export const createBodySchema = z.strictObject({ title: z.string().min(1).max(200) });

export const previewBodySchema = z.strictObject({ bodyMd: z.string().max(MAX_BODY_MD) });

/** `base` is the draft stamp the editor last saw; required, so a publish can never skip the check. */
export const publishBodySchema = z.strictObject({ base: stamp });

/** `?base=null` or `?base=<ms>`, required. Digits only: no sign, fraction or exponent. */
export const baseQuerySchema = z.object({
  base: z.union([
    z.literal("null").transform(() => null),
    z
      .string()
      .regex(/^\d{1,16}$/)
      .transform(Number)
      .pipe(z.number().int()),
  ]),
});

/** Zod issues in the shape the editor shows under its fields. */
export function toIssues(issues: readonly z.core.$ZodIssue[]): Issue[] {
  return issues.map((i) => ({
    path: i.path.map((p) => (typeof p === "number" ? p : String(p))),
    message: i.message,
  }));
}

/** Sets the status and returns the body, for answers that are data and not thrown errors. */
export function reply<T>(event: H3Event, status: number, body: T): T {
  setResponseStatus(event, status);
  return body;
}

export type Parsed<T> = { ok: true; data: T } | { ok: false; response: { issues: Issue[] } };

function parsed<T>(result: z.ZodSafeParseResult<T>, event: H3Event): Parsed<T> {
  if (result.success) return { ok: true, data: result.data };
  setResponseStatus(event, 400);
  return { ok: false, response: { issues: toIssues(result.error.issues) } };
}

/** The JSON body checked against `schema`; a malformed body is a failed parse, never a 500. */
export async function parseBody<T>(event: H3Event, schema: z.ZodType<T>): Promise<Parsed<T>> {
  const body = await readBody(event).catch(() => undefined);
  return parsed(schema.safeParse(body), event);
}

/** The query string checked against `schema`. */
export function parseQuery<T>(event: H3Event, schema: z.ZodType<T>): Parsed<T> {
  return parsed(schema.safeParse(getQuery(event)), event);
}
