<script setup lang="ts">
import { useThemeStore } from "~/stores/theme";

const theme = useThemeStore();
</script>

<template>
  <button
    type="button"
    class="m-btn m-btn--secondary lt-icon-btn"
    :aria-label="`Switch to ${theme.mode === 'dark' ? 'light' : 'dark'} mode`"
    :aria-pressed="theme.mode === 'light'"
    @click="theme.toggle()"
  >
    <!-- Half-filled disc; the filled half flips with the mode. -->
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2" />
      <path v-if="theme.mode === 'dark'" d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" />
      <path v-else d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" />
    </svg>
  </button>
</template>
