<script setup lang="ts">
import { computed, onBeforeUnmount } from "vue";
import { useAdminApi } from "~/composables/useAdminApi";
import { useCacheWarning } from "~/composables/useCacheWarning";
import { CACHE_CLEARED } from "~/utils/admin/editorMessages";

/** Clears the cache at any time. While AdminCacheWarning shows its own button for that, this one makes way. */
const { state, done, hasWarning, clear, dismiss } = useCacheWarning(useAdminApi());
onBeforeUnmount(dismiss);

const RESULTS: Partial<Record<typeof state.value, string>> = {
  clearing: "Clearing the cache",
  cleared: CACHE_CLEARED,
  failed: "The cache was not cleared. Try again later, or see the admin runbook.",
};
/** Empty when the outcome is that of a warning, which shows it itself. */
const result = computed(() => (done.value === null ? RESULTS[state.value] : undefined) ?? "");
</script>

<template>
  <section v-if="!hasWarning" class="admin-section" aria-labelledby="cache">
    <div class="admin-section__head">
      <h2 id="cache">Cache</h2>
      <button type="button" class="admin-button" :aria-disabled="state === 'clearing'" @click="clear">Clear the cache</button>
    </div>
    <p class="admin-section__note">
      Publish and Delete clear the cache themselves. Clear it here when visitors still see an old page, or after a change
      made directly in the database.
    </p>
    <p class="admin-section__note" role="status">{{ result }}</p>
  </section>
</template>
