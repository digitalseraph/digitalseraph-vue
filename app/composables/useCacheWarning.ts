import { ref } from "vue";
import type { PublishResponse } from "#shared/types/admin";
import type { AdminApi } from "~/composables/useAdminApi";

/** Whether visitors may still see an old page. It outlives the editor of one load, as the cache does. */
export function useCacheWarning(api: Pick<AdminApi, "purge">) {
  const state = ref<"fine" | "stale" | "clearing" | "failed" | "cleared">("fine");
  let latest = 0;

  /** Takes the purge result of a write that changed the site. */
  function report(purge: PublishResponse["purge"]): void {
    latest += 1;
    state.value = purge === "ok" ? "fine" : "stale";
  }

  async function clear(): Promise<void> {
    if (state.value === "clearing") return;
    const ticket = latest;
    state.value = "clearing";
    // Without an answer the cache counts as not cleared: a purge too many does no harm.
    const isCleared = await api.purge().then((answer) => answer.purge === "ok", () => false);
    // A purge from before a later write says nothing about that write.
    if (ticket === latest) state.value = isCleared ? "cleared" : "failed";
  }

  return { state, report, clear };
}

export type CacheWarning = ReturnType<typeof useCacheWarning>;
