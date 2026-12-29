<script setup lang="ts">
import type { AutosaveState } from "~/composables/useAutosave";

defineProps<{ state: AutosaveState }>();

const TEXT: Record<AutosaveState, string> = {
  saved: "Saved",
  unsaved: "Unsaved changes",
  failed: "Save failed",
  conflict: "Changed elsewhere - reload",
};
</script>

<template>
  <p class="admin-status" :class="`admin-status--${state}`" role="status" aria-live="polite">{{ TEXT[state] }}</p>
</template>
