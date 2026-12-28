/** Cache-Control for a page rendered with a failed read: never stored, at the edge or in the browser. */
export const NO_STORE = "private, no-store";

interface PayloadLike {
  error?: unknown;
  _errors?: Record<string, unknown>;
}

/** True when any async data read (or the page itself) failed while server-rendering. */
export function hasPayloadErrors(payload: PayloadLike): boolean {
  if (payload.error) return true;
  return Object.values(payload._errors ?? {}).some((error) => error !== null && error !== undefined);
}
