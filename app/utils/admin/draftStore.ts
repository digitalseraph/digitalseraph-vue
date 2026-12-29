import { ref } from "vue";
import type { DeleteResponse, EditableItem, Issue } from "#shared/types/admin";
import { statusOf, type AdminApi } from "~/composables/useAdminApi";

export type DraftEdit = { data: Record<string, unknown>; bodyMd?: string };
export type StoreAnswer = { ok: true; issues: Issue[] } | { ok: false; reason: "conflict" | "not-found" };

const contentOf = ({ data, bodyMd }: DraftEdit | EditableItem): string => JSON.stringify([data, bodyMd ?? null]);
const isSame = (a: DraftEdit | EditableItem, b: DraftEdit | EditableItem): boolean => contentOf(a) === contentOf(b);

/**
 * One item on the server, and the stamps that say which version this page has. Every write goes through here, so none
 * is sent with an old stamp and nothing of another tab is overwritten.
 */
export function createDraftStore(item: EditableItem, api: AdminApi) {
  const hasDraft = ref(item.hasDraft);
  const isPublished = ref(!item.neverPublished);
  let stamps = { base: item.draftUpdatedAt, basePublishedAt: item.publishedAt };
  /** The saves since the last one that was stored for certain. The server may hold any of them. */
  let unanswered: DraftEdit[] = [];
  let publishing: Promise<unknown> = Promise.resolve();
  /** A delete got no answer: it may have worked. */
  let mayBeRemoved = false;

  /** This page's version is now the one with this stamp. */
  function accept(draftUpdatedAt: number | null): void {
    stamps = { ...stamps, base: draftUpdatedAt };
    unanswered = [];
    hasDraft.value = true;
  }

  async function send(edit: DraftEdit): Promise<StoreAnswer> {
    unanswered = [...unanswered, edit];
    const result = await api.saveDraft(item.ref, { ...edit, ...stamps });
    if (result.ok) accept(result.draftUpdatedAt);
    return result;
  }

  /** After a conflict: the edit of this page that the server holds, when only the answer to its save was lost. */
  async function findOwnSave(): Promise<DraftEdit | undefined> {
    const stored = await api.item(item.ref);
    if (!stored.hasDraft || stored.publishedAt !== stamps.basePublishedAt) return undefined;
    const own = unanswered.find((edit) => isSame(edit, stored));
    if (own) accept(stored.draftUpdatedAt);
    return own;
  }

  /** Rejects when it is not known to be stored; the next save then sorts it out. */
  async function save(edit: DraftEdit): Promise<StoreAnswer> {
    // A running publish brings new stamps.
    await publishing;
    const result = await send(edit);
    if (result.ok || result.reason !== "conflict") return result;
    const own = await findOwnSave();
    if (!own) return result;
    return isSame(own, edit) ? { ok: true, issues: [] } : send(edit);
  }

  /** Publishes the version of the last save. Rejects when no answer came. */
  async function publish() {
    const running = api.publish(item.ref, stamps.base).then((result) => {
      if (result.ok) {
        stamps = { base: null, basePublishedAt: result.publishedAt };
        isPublished.value = true;
      }
      if (result.ok || result.reason === "no-draft") hasDraft.value = false;
      return result;
    });
    publishing = running.catch(() => undefined);
    return running;
  }

  const discard = () => api.discard(item.ref, stamps.base);

  /**
   * Deletes the item, whichever version it has. An item that is gone already is no failure. When it probably went with
   * an earlier try of this page, the purge of that try is not known, and counts as failed.
   */
  async function remove(): Promise<DeleteResponse["purge"]> {
    if (!("slug" in item.ref)) throw new Error("Only a project or a post can be deleted.");
    try {
      return (await api.remove(item.ref.type, item.ref.slug)).purge;
    } catch (error) {
      const status = statusOf(error);
      if (status === 404) return mayBeRemoved && isPublished.value ? "failed" : null;
      if (status === undefined) mayBeRemoved = true;
      throw error;
    }
  }

  return { hasDraft, isPublished, isDeletable: "slug" in item.ref, save, publish, discard, remove };
}

export type DraftStore = ReturnType<typeof createDraftStore>;
