import { vi } from "vitest";
import type { AdminLists, EditableItem, Issue, PublishResponse } from "#shared/types/admin";
import type { AdminApi } from "~/composables/useAdminApi";

type Method =
  | "item" | "saveDraft" | "publish" | "discard" | "purge" | "upload" | "preview" | "lists" | "create" | "remove";
/**
 * What happens to one call. "lost": the server does its part and the answer does not arrive. "offline": the
 * server never hears of it. A number is an error status.
 */
type Fate = "lost" | "offline" | number;

/** In every error, as the CSRF token is in the real ones. It may never be shown or logged. */
export const SECRET = "csrf-secret";

export const DATA = { title: "A post", date: "2026-01-02", tags: ["a"], excerpt: "About it." };

export const itemOf = (rest: Partial<EditableItem> = {}): EditableItem => ({
  ref: { type: "writing", slug: "a-post" },
  status: "published",
  data: DATA,
  bodyMd: "Text",
  hasDraft: false,
  neverPublished: false,
  draftUpdatedAt: null,
  publishedAt: 500,
  ...rest,
});

const DRAFT = { hasDraft: true, draftUpdatedAt: 900 };
export const draftOf = (rest: Partial<EditableItem> = {}) => itemOf({ ...DRAFT, ...rest });
export const newPostOf = (rest: Partial<EditableItem> = {}) =>
  draftOf({ status: "draft", neverPublished: true, publishedAt: null, ...rest });

const failure = (statusCode?: number) => Object.assign(new Error(`failed with ${SECRET}`), statusCode && { statusCode });

/** Stands in for /api/admin with one item and the lists, which know nothing of each other, and checks stamps as server/utils/adminRepo.ts and publish.ts do. */
export function fakeAdminServer(start: EditableItem = itemOf()) {
  let stored: EditableItem | null = start;
  let published = start;
  let lists: AdminLists = { work: [], writing: [] };
  let clock = 1000;
  let publishIssues: Issue[] = [];
  let draftIssues: Issue[] = [];
  let purge: PublishResponse["purge"] = "ok";
  const calls: { method: Method; args: unknown[] }[] = [];
  const fates: Partial<Record<Method, (Fate | null)[]>> = {};
  const gates: Partial<Record<Method, Promise<void>[]>> = {};
  const late: Partial<Record<Method, ((run: () => unknown) => void)[]>> = {};

  async function answer<T>(method: Method, args: unknown[], run: () => T): Promise<T> {
    calls.push({ method, args });
    const arriveLater = late[method]?.shift();
    if (arriveLater) {
      arriveLater(run);
      throw failure();
    }
    const fate = fates[method]?.shift();
    await gates[method]?.shift();
    if (fate === "offline") throw failure();
    if (typeof fate === "number") throw failure(fate);
    const result = run();
    if (fate === "lost") throw failure();
    return result;
  }

  const api = {
    item: vi.fn((ref) =>
      answer("item", [ref], () => {
        if (!stored) throw failure(404);
        return structuredClone(stored);
      }),
    ),
    saveDraft: vi.fn((ref, input) =>
      answer("saveDraft", [ref, input], () => {
        if (!stored) return { ok: false, reason: "not-found" } as const;
        const { data, bodyMd, base, basePublishedAt } = structuredClone(input);
        if (stored.draftUpdatedAt !== base || stored.publishedAt !== basePublishedAt) return { ok: false, reason: "conflict" } as const;
        const draftUpdatedAt = ++clock;
        stored = { ...stored, data, bodyMd: bodyMd ?? null, hasDraft: true, draftUpdatedAt };
        return { ok: true, draftUpdatedAt, issues: [...draftIssues] } as const;
      }),
    ),
    publish: vi.fn((ref, base) =>
      answer("publish", [ref, base], () => {
        if (!stored) return { ok: false, status: 404 } as const;
        if (!stored.hasDraft) return { ok: false, status: 409, reason: "no-draft" } as const;
        if (stored.draftUpdatedAt !== base) return { ok: false, status: 409, reason: "conflict" } as const;
        if (publishIssues.length) return { ok: false, status: 422, issues: [...publishIssues] } as const;
        const publishedAt = ++clock;
        stored = { ...stored, status: "published", hasDraft: false, neverPublished: false, draftUpdatedAt: null, publishedAt };
        published = stored;
        return { ok: true, publishedAt, purge } as const;
      }),
    ),
    discard: vi.fn((ref, base) =>
      answer("discard", [ref, base], () => {
        if (!stored) throw failure(404);
        if (stored.draftUpdatedAt !== base) return "conflict" as const;
        stored = { ...published, hasDraft: false, draftUpdatedAt: null };
        return "ok" as const;
      }),
    ),
    purge: vi.fn(() => answer("purge", [], () => ({ purge }))),
    upload: vi.fn((file) => answer("upload", [file], () => ({ key: "k.png", url: "/media/k.png" }))),
    preview: vi.fn((md) => answer("preview", [md], () => ({ type: "minimark" as const, value: [["p", {}, md]] }))),
    session: vi.fn(),
    lists: vi.fn(() => answer("lists", [], () => structuredClone(lists))),
    create: vi.fn((type: "work" | "writing", slug: string, { title, today }: { title: string; today: string }) =>
      answer("create", [type, slug, { title, today }], () => {
        if (lists[type].some((item) => item.slug === slug)) throw failure(409);
        const created = newPostOf({ ref: { type, slug }, data: { title } });
        const { status, hasDraft, draftUpdatedAt, publishedAt } = created;
        lists = { ...lists, [type]: [{ slug, title, date: null, status, hasDraft, draftUpdatedAt, publishedAt }, ...lists[type]] };
        return created;
      }),
    ),
    remove: vi.fn((type, slug) =>
      answer("remove", [type, slug], () => {
        if (!stored) throw failure(404);
        const wasPublished = stored.status === "published";
        stored = null;
        return { ok: true, purge: wasPublished ? purge : null } as const;
      }),
    ),
    signOut: vi.fn(),
  } satisfies { [K in keyof AdminApi]: unknown };

  return {
    api: api as typeof api & AdminApi,
    calls,
    /** The methods called, in order. */
    order: () => calls.map(({ method }) => method),
    /** What each save sent. */
    saves: () => api.saveDraft.mock.calls.map(([, input]) => input),
    stored: () => stored,
    listsAre: (next: AdminLists) => void (lists = next),
    /** What happens to the next calls of a method, one after the other; null is no trouble. */
    next: (method: Method, ...list: (Fate | null)[]) => void (fates[method] = [...(fates[method] ?? []), ...list]),
    /** Holds the next call of a method on its way to the server, until the returned function runs. */
    hold(method: Method): () => void {
      let release!: () => void;
      gates[method] = [...(gates[method] ?? []), new Promise<void>((resolve) => (release = resolve))];
      return release;
    },
    /** The page gives up on the next call of a method, and the server gets it only when the returned function runs. */
    arriveLate(method: Method): () => void {
      let run: () => unknown = () => {};
      late[method] = [...(late[method] ?? []), (call) => void (run = call)];
      return () => void run();
    },
    /** Another tab saves a draft. */
    saveElsewhere(rest: Partial<EditableItem> = {}) {
      stored = { ...stored!, data: { ...DATA, title: "Elsewhere" }, hasDraft: true, draftUpdatedAt: ++clock, ...rest };
    },
    publishElsewhere() {
      stored = { ...stored!, hasDraft: false, draftUpdatedAt: null, publishedAt: ++clock };
      published = stored;
    },
    deleteElsewhere: () => void (stored = null),
    refusePublishWith: (issues: Issue[]) => void (publishIssues = issues),
    answerSavesWith: (issues: Issue[]) => void (draftIssues = issues),
    purgeAnswers: (result: PublishResponse["purge"]) => void (purge = result),
  };
}
