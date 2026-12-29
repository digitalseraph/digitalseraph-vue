import { ref, shallowRef } from "vue";
import type { AdminLists } from "#shared/types/admin";
import type { AdminApi } from "~/composables/useAdminApi";

/** Loads both lists: at once, and again when asked. The old ones stay until the new ones are there. */
export function useAdminLists(api: Pick<AdminApi, "lists">) {
  /** Null until they have loaded once. */
  const lists = shallowRef<AdminLists | null>(null);
  const status = ref<"loading" | "failed" | "loaded">("loading");
  let latest = 0;

  async function load(): Promise<void> {
    latest += 1;
    const ticket = latest;
    status.value = "loading";
    // The error is not kept: only that there are no lists.
    const answer = await api.lists().catch(() => null);
    // A later load knows better, whichever answer comes first.
    if (ticket !== latest) return;
    if (answer) lists.value = answer;
    status.value = answer ? "loaded" : "failed";
  }
  void load();

  return { lists, status, load };
}
