<script setup lang="ts">
import { nextTick, onErrorCaptured, onMounted, ref, shallowRef } from "vue";
import type { PreviewMessage } from "#shared/types/admin";
import { useFileDropGuard } from "~/composables/useFileDropGuard";
import { usePreviewChannel } from "~/composables/usePreviewChannel";
import { useReadOnlyPage } from "~/composables/useReadOnlyPage";
import { useThemeStore } from "~/stores/theme";
import { THEME_PENDING_CLASS } from "~/themes/headScript";
import { preloadTheme } from "~/themes/registry";

type Preview = Extract<PreviewMessage, { type: "preview" }>;

// The editor frames this page and sends it the draft. It shows the theme's own layout and view, and nothing else.
const store = useThemeStore();
const shown = shallowRef<Pick<Preview, "view" | "props"> | null>(null);
/** Counts the fresh starts after a view that broke. */
const attempt = ref(0);
let latest = 0;
let isBroken = false;

useReadOnlyPage();
useFileDropGuard();
const send = usePreviewChannel(
  () => window.parent,
  (message) => {
    if (message.type === "preview") void show(message);
  },
);

// Held here as app.vue does for the public pages, so a theme switch does not fetch it again.
useContentIndex();
useResume();
useSiteSettings();

async function show({ view, theme, mode, props }: Preview) {
  const ticket = ++latest;
  const isLoaded = await preloadTheme(theme);
  if (ticket !== latest) return;
  if (!isLoaded) return send({ type: "failed", reason: "theme" });

  // Only `activate` and `apply`: the store's other actions write the visitor's own choice.
  if (!shown.value || store.active !== theme) store.activate(theme);
  store.mode = mode;
  store.apply();
  if (isBroken) attempt.value += 1;
  isBroken = false;
  shown.value = { view, props };

  await nextTick();
  if (ticket === latest && !isBroken) send({ type: "shown" });
}

onErrorCaptured((error) => {
  console.error("[preview] the view failed:", error);
  if (!isBroken) send({ type: "failed", reason: "view" });
  isBroken = true;
  // The editor says so. Nuxt would put its error page here, and the preview could not come back.
  return false;
});

onMounted(() => {
  // The head script hides the page while a stored public theme loads; the preview never loads that one.
  document.documentElement.classList.remove(THEME_PENDING_CLASS);
  send({ type: "ready" });
});
</script>

<template>
  <!-- New content changes only the props, so the page keeps its place and no entrance animation runs again. -->
  <ThemedView v-if="shown" :key="attempt" name="layout">
    <ThemedView :name="shown.view" v-bind="shown.props" />
  </ThemedView>
</template>
