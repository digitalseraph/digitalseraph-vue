import { computed, type Ref } from "vue";
import { statusOf } from "~/composables/useAdminApi";
import type { Autosave } from "~/composables/useAutosave";
import type { CacheWarning } from "~/composables/useCacheWarning";
import type { DraftStore } from "~/utils/admin/draftStore";
import { deleteFailure } from "~/utils/admin/editorMessages";

export interface DeletionContext extends Pick<Autosave<unknown>, "pause" | "resume"> {
  store: DraftStore;
  uploads: Readonly<Ref<number>>;
  reportCache: CacheWarning["report"];
}

/** Delete. Unlike the other actions it saves nothing first, and needs neither a valid form nor the newest version. */
export function useItemDeletion(
  { store, uploads, reportCache, pause, resume }: DeletionContext,
  /** Shared with the other actions, since only one runs at a time. */
  { busy, start, problem }: { busy: Ref<string | null>; start: (action: "delete") => void; problem: Ref<string | null> },
) {
  const canDelete = computed(() => store.isDeletable && !busy.value && uploads.value === 0);
  let deletion: Promise<boolean> = Promise.resolve(false);

  async function send(): Promise<boolean> {
    // From here on the text goes away, so it is not saved, and a save that runs already does not matter.
    await pause();
    try {
      reportCache("Deleted", await store.remove());
      return true;
    } catch (error) {
      problem.value = deleteFailure(statusOf(error));
      busy.value = null;
      resume();
      return false;
    }
  }

  /** True when the item is gone. This editor then stays busy, and saves nothing more. */
  function remove(): Promise<boolean> {
    if (!canDelete.value) return Promise.resolve(false);
    start("delete");
    deletion = send();
    return deletion;
  }

  /** Whether the item is gone. Waits for a delete that runs. */
  const isDeleted = () => deletion;

  return { hasDelete: store.isDeletable, canDelete, remove, isDeleted };
}
