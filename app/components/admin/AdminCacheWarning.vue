<script setup lang="ts">
import { ref } from "vue";
import { useAdminApi } from "~/composables/useAdminApi";

/** Shown after a write that changed the site when the purge that follows it failed. */
defineProps<{
  /** What was done, as the sentence starts: "Published". */
  done: string;
}>();

const { purge } = useAdminApi();
const state = ref<"stale" | "clearing" | "failed" | "cleared">("stale");

async function clearCache() {
  if (state.value === "clearing") return;
  state.value = "clearing";
  // Without an answer the cache counts as not cleared: a purge too many does no harm.
  const isCleared = await purge().then((answer) => answer.purge === "ok", () => false);
  state.value = isCleared ? "cleared" : "failed";
}
</script>

<template>
  <div class="admin-cache" role="status">
    <p v-if="state === 'cleared'">The cache is cleared. Visitors see the current pages.</p>
    <template v-else>
      <p class="admin-cache__warning">
        {{ done }}, but the cache was not cleared: visitors may see the old page until the next purge (see the admin runbook).
      </p>
      <p v-if="state === 'failed'">The cache is still not cleared. Try again later, or see the admin runbook.</p>
      <button type="button" class="admin-link" :aria-disabled="state === 'clearing'" @click="clearCache">Clear the cache again</button>
    </template>
  </div>
</template>
