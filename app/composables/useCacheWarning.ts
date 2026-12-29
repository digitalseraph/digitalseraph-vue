import { computed } from "vue";
import type { DeleteResponse } from "#shared/types/admin";
import type { AdminApi } from "~/composables/useAdminApi";

/** What a write has done. "Unknown": a publish got no answer, so it may have worked. */
export type Done = "Published" | "Deleted" | "Unknown";
type Warning = {
  state: "fine" | "stale" | "clearing" | "failed" | "cleared";
  /** The newest write that left the cache as it was. Null when none did, and the author clears the cache all the same. */
  done: Done | null;
  /** Counts the writes that changed the public site. */
  writes: number;
};

/**
 * Whether visitors may still see an old page. One state for the whole admin, as there is one cache; a page load
 * forgets it. `useState` gives each request on the server its own.
 */
export function useCacheWarning(api: Pick<AdminApi, "purge">) {
  const warning = useState<Warning>("admin-cache", () => ({ state: "fine", done: null, writes: 0 }));
  const set = (state: Warning["state"]) => void (warning.value = { ...warning.value, state });

  /** Takes the purge result of a write; null when it changed nothing that visitors see. */
  function report(done: Done, purge: DeleteResponse["purge"]): void {
    if (purge === null) return;
    warning.value = { state: purge === "ok" ? "fine" : "stale", done, writes: warning.value.writes + 1 };
  }

  async function clear(): Promise<void> {
    const { state, done, writes } = warning.value;
    if (state === "clearing") return;
    const isSettled = state === "fine" || state === "cleared";
    warning.value = { state: "clearing", done: isSettled ? null : done, writes };
    // Without an answer the cache counts as not cleared: a purge too many does no harm.
    const isCleared = await api.purge().then((answer) => answer.purge === "ok", () => false);
    // A purge from before a later write says nothing about that write.
    if (writes === warning.value.writes) set(isCleared ? "cleared" : "failed");
  }

  /** Forgets how a purge ended, once the author has seen it. A warning about a write stays until the cache is cleared. */
  function dismiss(): void {
    const { state, done } = warning.value;
    if (state === "cleared" || (state === "failed" && done === null)) set("fine");
  }

  return {
    state: computed(() => warning.value.state),
    done: computed(() => warning.value.done),
    /** Whether a write left the cache as it was and no purge has worked since. */
    hasWarning: computed(() => warning.value.done !== null && !["fine", "cleared"].includes(warning.value.state)),
    report,
    clear,
    dismiss,
  };
}

export type CacheWarning = ReturnType<typeof useCacheWarning>;
