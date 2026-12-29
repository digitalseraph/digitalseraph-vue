import type {
  AdminLists,
  AdminSessionInfo,
  DeleteResponse,
  EditableItem,
  Issue,
  PublishRefusal,
  PublishResponse,
  PurgeResponse,
  SaveDraftInput,
  SaveDraftResult,
  UploadResult,
} from "#shared/types/admin";
import type { ContentRef, MinimarkBody } from "#shared/types/content";

/** What has a list, and can be created and deleted. */
export type ItemType = Extract<ContentRef, { slug: string }>["type"];
/** `today` is the author's own day, as `YYYY-MM-DD`: a post gets it as its date, and a project its year. */
export type NewItem = { title: string; today: string };
type Write = {
  method: "POST" | "PUT" | "DELETE";
  body?: Blob | Record<string, unknown>;
  query?: Record<string, string>;
  limitMs?: number;
};

/** How long a request may take, its answer included. One that ran out counts as "no answer", as a lost one does. */
const REQUEST_LIMIT_MS = 30_000;
const UPLOAD_LIMIT_MS = 5 * 60_000;

/** Every answered error of a publish: a 409 has a `reason`, a 422 has `issues`, a 401 or 403 is a refused session. */
export type PublishFailure = { ok: false; status: number; reason?: PublishRefusal["reason"]; issues?: Issue[] };
export type PreviewFailure = { ok: false; issues: Issue[] };

export interface AdminApi {
  session(): Promise<AdminSessionInfo>;
  lists(): Promise<AdminLists>;
  item(ref: ContentRef): Promise<EditableItem>;
  /** Throws a 409 when the slug is taken. */
  create(type: ItemType, slug: string, item: NewItem): Promise<EditableItem>;
  /** Show `purge` when it is not "ok" or null: visitors may still see the deleted page. */
  remove(type: ItemType, slug: string): Promise<DeleteResponse>;
  /** Throws for anything but success, a conflict and a missing item, so autosave counts it as failed. */
  saveDraft(ref: ContentRef, input: SaveDraftInput): Promise<SaveDraftResult>;
  discard(ref: ContentRef, base: number | null): Promise<"ok" | "conflict">;
  purge(): Promise<PurgeResponse>;
  /** Throws only when there was no answer. */
  publish(ref: ContentRef, base: number | null): Promise<PublishResponse | PublishFailure>;
  preview(bodyMd: string): Promise<MinimarkBody | PreviewFailure>;
  upload(file: Blob): Promise<UploadResult>;
  /** Ends the session, then loads the public site: /admin would start a new sign-in at once. Throws when it may still be open. */
  signOut(): Promise<void>;
}

/** The path form of a ref: `about`, `work/<slug>`. Encoded, so a slug from the address bar cannot name another item. */
export const refPath = (ref: ContentRef): string => ("slug" in ref ? `${ref.type}/${encodeURIComponent(ref.slug)}` : ref.type);

/** The status of a failed call; undefined when no answer came. */
export const statusOf = (error: unknown): number | undefined => (error as { statusCode?: number } | null)?.statusCode;

type Refusal = { reason?: PublishRefusal["reason"]; issues?: Issue[] };
/** The body of an answered error, empty when it has none. */
const refusalOf = (error: unknown): Refusal => (error as { data?: Refusal } | null)?.data ?? {};

// Browser only (see `guarded`), so these are never shared between visitors.
let pendingSession: Promise<AdminSessionInfo> | null = null;
let signInRedirects = 0;
let hasSignedOut = false;

/** Loads sign-in, which comes back to this page. The query is left out: the server only accepts a plain admin path. */
function goToSignIn(): void {
  signInRedirects += 1;
  window.location.assign(`/admin/auth/login?redirect=${encodeURIComponent(window.location.pathname)}`);
}

/** `$fetch` with a time limit. Its own `timeout` ends when the headers are there; a signal covers the body as well. */
const limitedFetch = <T>(
  url: string,
  { limitMs = REQUEST_LIMIT_MS, ...options }: Partial<Write> & { headers?: Record<string, string> } = {},
) => $fetch<T>(url, { ...options, signal: AbortSignal.timeout(limitMs) });

/** The session and the requests that need it. */
function useAdminRequests() {
  const cached = useState<AdminSessionInfo | null>("admin-session", () => null);

  async function fetchSession(): Promise<AdminSessionInfo> {
    const session = await limitedFetch<AdminSessionInfo>("/api/admin/session");
    cached.value = session;
    hasSignedOut = false;
    return session;
  }

  async function currentSession(): Promise<AdminSessionInfo> {
    if (cached.value) return cached.value;
    pendingSession ??= fetchSession().finally(() => {
      pendingSession = null;
    });
    return pendingSession;
  }

  async function send<T>(path: string, options: Write): Promise<T> {
    const { csrf } = await currentSession();
    return limitedFetch<T>(`/api/admin/${path}`, { ...options, headers: { "x-csrf-token": csrf } });
  }

  /**
   * Runs a call. A refused session is forgotten, so the next call asks for a new token; a 401 also starts
   * a sign-in, once for all the calls that were already running.
   */
  async function guarded<T>(call: () => Promise<T>): Promise<T> {
    if (import.meta.server) throw new Error("The admin API is only called in the browser.");
    const redirectsBefore = signInRedirects;
    try {
      return await call();
    } catch (error) {
      const status = statusOf(error);
      if (status === 401 || status === 403) cached.value = null;
      if (status === 401 && !hasSignedOut && signInRedirects === redirectsBefore) goToSignIn();
      throw error;
    }
  }

  async function signOut(): Promise<void> {
    // The remembered token may be from before a sign-in in another tab.
    cached.value = null;
    try {
      await send("logout", { method: "POST" });
    } catch (error) {
      if (statusOf(error) !== 401) throw error;
    } finally {
      // Ended or refused, this session is not used again.
      cached.value = null;
    }
    // Until the next session, so an autosave that runs while the public site loads starts no sign-in.
    hasSignedOut = true;
    window.location.assign("/");
  }

  return {
    session: () => guarded(currentSession),
    read: <T>(path: string) => guarded(() => limitedFetch<T>(`/api/admin/${path}`)),
    write: <T>(path: string, options: Write) => guarded(() => send<T>(path, options)),
    signOut,
  };
}

/** The browser's side of /api/admin. An error that is not part of a method's result is thrown, for the caller to show. */
export function useAdminApi(): AdminApi {
  const { session, read, write, signOut } = useAdminRequests();

  async function saveDraft(ref: ContentRef, input: SaveDraftInput): Promise<SaveDraftResult> {
    try {
      return await write<SaveDraftResult>(`draft/${refPath(ref)}`, { method: "PUT", body: input });
    } catch (error) {
      if (statusOf(error) === 409) return { ok: false, reason: "conflict" };
      if (statusOf(error) === 404) return { ok: false, reason: "not-found" };
      throw error;
    }
  }

  async function discard(ref: ContentRef, base: number | null): Promise<"ok" | "conflict"> {
    try {
      await write(`draft/${refPath(ref)}`, { method: "DELETE", query: { base: String(base) } });
      return "ok";
    } catch (error) {
      if (statusOf(error) === 409) return "conflict";
      throw error;
    }
  }

  async function publish(ref: ContentRef, base: number | null): Promise<PublishResponse | PublishFailure> {
    try {
      return await write<PublishResponse>(`publish/${refPath(ref)}`, { method: "POST", body: { base } });
    } catch (error) {
      const status = statusOf(error);
      if (status === undefined) throw error;
      const { reason, issues } = refusalOf(error);
      return { ok: false, status, ...(reason && { reason }), ...(issues && { issues }) };
    }
  }

  async function preview(bodyMd: string): Promise<MinimarkBody | PreviewFailure> {
    try {
      return await write<MinimarkBody>("preview", { method: "POST", body: { bodyMd } });
    } catch (error) {
      const { issues } = refusalOf(error);
      if (issues) return { ok: false, issues };
      throw error;
    }
  }

  return {
    session,
    lists: () => read("items"),
    item: (ref) => read(`items/${refPath(ref)}`),
    create: (type, slug, { title, today }) => write(`items/${refPath({ type, slug })}`, { method: "POST", body: { title, today } }),
    remove: (type, slug) => write(`items/${refPath({ type, slug })}`, { method: "DELETE" }),
    saveDraft,
    discard,
    purge: () => write("purge", { method: "POST" }),
    publish,
    preview,
    upload: (file) => write("media", { method: "POST", body: file, limitMs: UPLOAD_LIMIT_MS }),
    signOut,
  };
}
