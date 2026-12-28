<script setup lang="ts">
type SaveState = "saved" | "unsaved" | "failed" | "conflict";

defineProps<{ state: SaveState }>();

const TEXT: Record<SaveState, string> = {
  saved: "Saved",
  unsaved: "Unsaved changes",
  failed: "Save failed",
  conflict: "Changed elsewhere - reload",
};
</script>

<template>
  <p class="admin-status" :class="`admin-status--${state}`" role="status" aria-live="polite">{{ TEXT[state] }}</p>
</template>
