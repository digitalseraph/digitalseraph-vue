<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useThemeStore } from "~/stores/theme";
import { THEME_LABELS } from "~/themes/ids";

/** A quicker switch shows nothing. */
const LOADING_DELAY_MS = 400;

const store = useThemeStore();
const isSlow = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;

watch(
  () => store.notice,
  (notice) => {
    clearTimeout(timer);
    isSlow.value = false;
    if (notice?.state === "loading") timer = setTimeout(() => { isSlow.value = true; }, LOADING_DELAY_MS);
  },
  { immediate: true },
);
onBeforeUnmount(() => clearTimeout(timer));

function dismiss() {
  store.dismissNotice();
  // The focused button goes, and with it a keyboard user's place on the page.
  const main = document.getElementById("main");
  if (!main) return;
  main.tabIndex = -1;
  main.focus({ preventScroll: true });
}

const failed = computed(() => (store.notice?.state === "failed" ? store.notice.theme : null));
const message = computed(() => {
  if (failed.value) return `${THEME_LABELS[failed.value]} could not load.`;
  return store.notice && isSlow.value ? `Loading ${THEME_LABELS[store.notice.theme]}...` : "";
});
</script>

<template>
  <div class="theme-notice" :class="{ 'theme-notice--shown': message }">
    <!-- Always there, because a screen reader only announces a status that it knew before. -->
    <p role="status">{{ message }}</p>
    <div v-if="failed" class="theme-notice__actions">
      <button type="button" @click="store.reloadInto(failed)">Reload and try again</button>
      <button type="button" @click="dismiss">Dismiss</button>
    </div>
  </div>
</template>

<style scoped>
/* Above the pages' own toasts and headers, below open menus. */
.theme-notice {
  position: fixed;
  inset-inline: 1rem;
  bottom: 1.5rem;
  z-index: 45;
  width: fit-content;
  max-width: calc(100% - 2rem);
  margin-inline: auto;
  color: var(--text);
  font-size: 0.875rem;
  /* Only the buttons take clicks: it can lie over the resume terminal's prompt. */
  pointer-events: none;
}
.theme-notice--shown {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.75rem;
  padding: 0.5rem 1rem;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: var(--canvas-raised);
}
.theme-notice__actions {
  display: flex;
  gap: 0.75rem;
  pointer-events: auto;
}
.theme-notice button {
  min-height: 32px;
  color: var(--accent);
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}
@media print {
  .theme-notice {
    display: none;
  }
}
</style>
