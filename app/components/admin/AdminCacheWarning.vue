<script setup lang="ts">
import type { CacheWarning } from "~/composables/useCacheWarning";

/** Stays until a purge or a later write clears the cache. */
defineProps<{
  cache: CacheWarning;
  /** What was done, as the sentence starts: "Published". */
  done: string;
}>();
</script>

<template>
  <div v-if="cache.state.value !== 'fine'" class="admin-cache" role="status">
    <p v-if="cache.state.value === 'cleared'">The cache is cleared. Visitors see the current pages.</p>
    <template v-else>
      <p class="admin-cache__warning">
        {{ done }}, but the cache was not cleared: visitors may see the old page until the next purge (see the admin runbook).
      </p>
      <p v-if="cache.state.value === 'failed'">The cache is still not cleared. Try again later, or see the admin runbook.</p>
      <button type="button" class="admin-link" :aria-disabled="cache.state.value === 'clearing'" @click="cache.clear">
        Clear the cache again
      </button>
    </template>
  </div>
</template>
