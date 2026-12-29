import { computed } from "vue";
import type { DeleteResponse } from "#shared/types/admin";
import type { AdminApi } from "~/composables/useAdminApi";

/** What the newest write that left the cache as it was has done, as the warning's sentence starts. */
type Done = "Published" | "Deleted";
type Warning = {
  state: "fine" | "stale" | "clearing" | "failed" | "cleared";
  done: Done;
  /** Counts the writes that changed the public site. */
  writes: number;
};

/**
 * Whether visitors may still see an old page. One state for the whole admin, as there is one cache; a page load
 * forgets it. `useState` gives each request on the server its own.
 */
export function useCacheWarning(api: Pick<AdminApi, "purge">) {
  const warning = useState<Warning>("admin-cache", () => ({ state: "fine", done: "Published", writes: 0 }));
  const set = (state: Warning["state"]) => void (warning.value = { ...warning.value, state });

  /** Takes the purge result of a write; null when it changed nothing that visitors see. */
  function report(done: Done, purge: DeleteResponse["purge"]): void {
    if (purge === null) return;
    warning.value = { state: purge === "ok" ? "fine" : "stale", done, writes: warning.value.writes + 1 };
  }

  async function clear(): Promise<void> {
    if (warning.value.state === "clearing") return;
    const { writes } = warning.value;
    set("clearing");
    // Without an answer the cache counts as not cleared: a purge too many does no harm.
    const isCleared = await api.purge().then((answer) => answer.purge === "ok", () => false);
    // A purge from before a later write says nothing about that write.
    if (writes === warning.value.writes) set(isCleared ? "cleared" : "failed");
  }

  /** Forgets that the cache was cleared, once the author has seen it. */
  function dismiss(): void {
    if (warning.value.state === "cleared") set("fine");
  }

  return {
    state: computed(() => warning.value.state),
    done: computed(() => warning.value.done),
    report,
    clear,
    dismiss,
  };
}

export type CacheWarning = ReturnType<typeof useCacheWarning>;
