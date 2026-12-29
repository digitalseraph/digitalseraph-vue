<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from "vue";
import type { UploadResult } from "#shared/types/admin";
import { useFileDropGuard } from "~/composables/useFileDropGuard";
import { useIsMac } from "~/composables/useIsMac";
// Types only: the module itself brings in CodeMirror and is loaded on demand.
import type { MarkdownCommand } from "~/utils/admin/markdownCommands";
import type { MarkdownEditorHandle } from "~/utils/admin/markdownEditor";

const props = defineProps<{
  /** Echo every emitted value at once. A later echo is taken for a loaded text and replaces what was typed since. */
  modelValue: string;
  /** The accessible name of the text. */
  label: string;
  upload: (file: File) => Promise<UploadResult>;
}>();
const emit = defineEmits<{
  "update:modelValue": [value: string];
  /** The number of running uploads. Hold a publish while it is above 0. */
  uploading: [count: number];
  /** A sentence for the author. */
  uploadError: [message: string];
}>();

const TOOLS: { command: MarkdownCommand; text: string; name: string; key: string }[] = [
  { command: "bold", text: "Bold", name: "Bold", key: "B" },
  { command: "italic", text: "Italic", name: "Italic", key: "I" },
  { command: "link", text: "Link", name: "Link", key: "K" },
  { command: "code", text: "Code", name: "Code", key: "E" },
  { command: "heading1", text: "H1", name: "Heading 1", key: "Alt+1" },
  { command: "heading2", text: "H2", name: "Heading 2", key: "Alt+2" },
  { command: "heading3", text: "H3", name: "Heading 3", key: "Alt+3" },
];

const hintId = useId();
const host = useTemplateRef("host");
const plainField = useTemplateRef("plainField");
const state = ref<"loading" | "ready" | "failed">("loading");
const isMac = useIsMac();
let editor: MarkdownEditorHandle | null = null;
let isUnmounted = false;

const shortcut = (key: string) => (isMac.value ? `Cmd+${key.replace("Alt", "Option")}` : `Ctrl+${key}`);

useFileDropGuard();

onMounted(async () => {
  try {
    const { createMarkdownEditor } = await import("~/utils/admin/markdownEditor");
    if (isUnmounted) return;
    const hadFocus = document.activeElement === plainField.value;
    editor = createMarkdownEditor({
      parent: host.value!,
      value: props.modelValue,
      label: props.label,
      describedBy: hintId,
      onChange: (text) => emit("update:modelValue", text),
      upload: (file) => props.upload(file),
      onUploading: (count) => emit("uploading", count),
      onUploadError: (message) => emit("uploadError", message),
    });
    state.value = "ready";
    if (hadFocus) editor.view.focus();
  } catch {
    // Shown to the author below, who goes on in the plain field.
    state.value = "failed";
  }
});
onBeforeUnmount(() => {
  isUnmounted = true;
  editor?.destroy();
});

// What the author types comes back here too, and the editor ignores a text it already has.
watch(() => props.modelValue, (value) => editor?.setText(value));
</script>

<template>
  <div class="admin-editor">
    <div class="admin-editor__sheet">
      <div class="admin-editor__tools" role="group" aria-label="Formatting">
        <!-- mousedown.prevent: a click leaves the focus and the selection in the text. -->
        <button
          v-for="{ command, text, name, key } in TOOLS"
          :key="command"
          type="button"
          class="admin-editor__tool"
          :class="`admin-editor__tool--${command}`"
          :title="`${name} (${shortcut(key)})`"
          :disabled="state !== 'ready'"
          @mousedown.prevent
          @click="editor?.run(command)"
        >{{ text }}</button>
      </div>
      <p v-if="state === 'failed'" class="admin-editor__failed" role="alert">
        The editor did not load. You can go on writing here, without the tools and without adding images. Reload the page to try again.
      </p>
      <div ref="host" />
      <textarea
        v-if="state !== 'ready'"
        ref="plainField"
        class="admin-editor__plain"
        :aria-label="label"
        :value="modelValue"
        :readonly="state === 'loading'"
        @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
      />
    </div>
    <p v-if="state !== 'failed'" :id="hintId" class="admin-editor__hint">
      Tab indents. To leave the editor, press <kbd>Escape</kbd>, then <kbd>Tab</kbd>.
    </p>
  </div>
</template>
