<script setup lang="ts">
import { onBeforeUnmount } from "vue";
import { useAdminApi } from "~/composables/useAdminApi";
import { useCacheWarning } from "~/composables/useCacheWarning";
import { CACHE_CLEARED, cacheWarning } from "~/utils/admin/editorMessages";

/** Stays until a purge or a later write clears the cache, on whichever page of the admin that happens. */
const { state, done, clear, dismiss } = useCacheWarning(useAdminApi());
onBeforeUnmount(dismiss);
</script>

<template>
  <div v-if="done && state !== 'fine'" class="admin-cache" role="status">
    <p v-if="state === 'cleared'">{{ CACHE_CLEARED }}</p>
    <template v-else>
      <p class="admin-cache__warning">{{ cacheWarning(done) }}</p>
      <p v-if="state === 'failed'">The cache is still not cleared. Try again later, or see the admin runbook.</p>
      <button type="button" class="admin-link" :aria-disabled="state === 'clearing'" @click="clear">
        Clear the cache again
      </button>
    </template>
  </div>
</template>
