<script setup lang="ts">
import { computed, ref, shallowRef, useId, useTemplateRef, watch } from "vue";
import type { PreviewMessage } from "#shared/types/admin";
import type { ContentRef, MinimarkBody } from "#shared/types/content";
import { useLateAnswer } from "~/composables/useLateAnswer";
import { usePreviewChannel } from "~/composables/usePreviewChannel";
import { useSiteSettings } from "~/composables/useSiteSettings";
import { THEME_IDS, THEME_LABELS, type ThemeId } from "~/themes/ids";
import { isFailure, type Preview } from "~/utils/admin/previewMessage";
import { previewProps, validData } from "~/utils/admin/previewProps";

/** Use one pane per item (`key`): it remembers the item's last valid data. */
const props = defineProps<{
  contentRef: ContentRef;
  /** Pass a new object for each change. */
  data: Record<string, unknown>;
  /** The rendered text; null until the first one. */
  body: MinimarkBody | null;
  /** Why the newest text is not in the preview. */
  error?: string | null;
}>();
const emit = defineEmits<{
  /** The author pressed Ctrl+S in the framed page. */
  save: [];
}>();

const LATE_AFTER_MS = 5000;

const MODES = [
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
] as const;

const id = useId();
const frame = useTemplateRef("frame");
/** The author's choice for this pane; the visitor's stored theme is never touched. */
const chosenTheme = ref<ThemeId | null>(null);
const siteTheme = ref<ThemeId | null>(null);
const theme = computed(() => chosenTheme.value ?? siteTheme.value);
const mode = ref<Preview["mode"]>("dark");
const isReady = ref(false);
/** True while the framed page has something to look at. */
const hasPage = ref(false);
/** Why the framed page did not show the newest preview, with the theme it was about. */
const failure = ref<{ reason: "theme" | "view"; theme: string } | null>(null);
const { isLate, wait, stop } = useLateAnswer(LATE_AFTER_MS);

// Not awaited: the editor does not wait for it. A failed read falls back to the default theme.
void useSiteSettings().then((site) => {
  siteTheme.value = site.value.theme;
});

const lastValid = shallowRef<Record<string, unknown> | null>(null);
watch(
  () => props.data,
  (data) => {
    lastValid.value = validData(props.contentRef.type, data) ?? lastValid.value;
  },
  { immediate: true },
);

const content = computed(() => props.body && previewProps(props.contentRef, props.data, props.body, lastValid.value));
const message = computed<Preview | null>(() =>
  content.value && theme.value ? { type: "preview", ...content.value, theme: theme.value, mode: mode.value } : null,
);

/** There is a text, but no data yet that a theme could show. */
const needsFields = computed(() => !!props.body && !content.value);

const send = usePreviewChannel(() => frame.value?.contentWindow, receive);
function sendPreview() {
  if (!isReady.value || !message.value) return;
  send(message.value);
  wait();
}
watch(message, sendPreview);
// The page is there and waits for the author, so the next wait starts with the first preview.
watch(() => isReady.value && needsFields.value, (isIdle) => isIdle && stop());

function receive(answer: PreviewMessage) {
  if (answer.type === "ready") {
    isReady.value = true;
    sendPreview();
  } else if (answer.type === "save") {
    emit("save");
  } else if (answer.type === "shown") {
    stop();
    failure.value = null;
    hasPage.value = true;
  } else if (isFailure(answer)) {
    stop();
    failure.value = { reason: answer.reason, theme: THEME_LABELS[answer.theme] };
    if (answer.reason === "view") hasPage.value = false;
  }
}

const failureText = computed(() => {
  if (!failure.value) return null;
  return failure.value.reason === "theme"
    ? `The ${failure.value.theme} theme did not load, so the preview has not changed. Choose another theme, or reload the page.`
    : `The ${failure.value.theme} theme could not show this page. Change the text or choose another theme to try again.`;
});
</script>

<template>
  <section class="admin-preview" aria-label="Preview">
    <div class="admin-preview__tools">
      <div class="admin-preview__choice">
        <label :for="`${id}-theme`" class="admin-preview__label">Theme</label>
        <select
          :id="`${id}-theme`"
          class="admin-preview__theme"
          :value="theme ?? ''"
          @change="chosenTheme = ($event.target as HTMLSelectElement).value as ThemeId"
        >
          <option v-for="themeId in THEME_IDS" :key="themeId" :value="themeId">{{ THEME_LABELS[themeId] }}</option>
        </select>
      </div>
      <fieldset class="admin-preview__choice">
        <legend class="admin-preview__label">Mode</legend>
        <label v-for="{ value, label } in MODES" :key="value" class="admin-preview__mode">
          <input v-model="mode" type="radio" :name="`${id}-mode`" :value="value" >{{ label }}
        </label>
      </fieldset>
    </div>
    <div class="admin-preview__notes" role="status">
      <p v-if="needsFields">The preview appears once the required fields are filled.</p>
      <p v-else-if="isLate">The preview is still loading. If it does not appear, choose another theme or reload the page.</p>
      <p v-if="error" class="admin-preview__problem">{{ error }}</p>
      <p v-if="failureText" class="admin-preview__problem">{{ failureText }}</p>
    </div>
    <iframe ref="frame" :hidden="!hasPage" class="admin-preview__frame" src="/admin/preview" title="Preview" />
  </section>
</template>
