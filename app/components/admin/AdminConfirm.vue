<script setup lang="ts">
import { computed, onMounted, ref, useId, useTemplateRef } from "vue";

/** Shown as long as it is mounted: take it away on either answer. */
const props = defineProps<{
  title: string;
  message: string;
  /** What the confirming button does. */
  action: string;
  /** A text to type before the action can be confirmed. */
  typeToConfirm?: string;
}>();
const emit = defineEmits<{ confirm: []; cancel: [] }>();

const id = useId();
const dialog = useTemplateRef("dialog");
const cancelButton = useTemplateRef("cancelButton");
const typed = ref("");
const canConfirm = computed(() => !props.typeToConfirm || typed.value === props.typeToConfirm);
let isConfirmed = false;
let opener: HTMLElement | null = null;

onMounted(() => {
  opener = document.activeElement as HTMLElement | null;
  dialog.value?.showModal();
  cancelButton.value?.focus();
});

function confirm() {
  if (!canConfirm.value) return;
  isConfirmed = true;
  dialog.value?.close();
}

// The one way out: a button, Escape, or the browser itself.
function onClose() {
  opener?.focus();
  if (isConfirmed) emit("confirm");
  else emit("cancel");
}
</script>

<template>
  <dialog ref="dialog" class="admin-dialog" :aria-labelledby="`${id}-title`" :aria-describedby="`${id}-message`" @close="onClose">
    <form @submit.prevent="confirm">
      <h2 :id="`${id}-title`">{{ title }}</h2>
      <p :id="`${id}-message`" class="admin-dialog__note">{{ message }}</p>
      <div v-if="typeToConfirm" class="admin-dialog__field">
        <label :for="`${id}-typed`">Type <strong>{{ typeToConfirm }}</strong> to confirm</label>
        <input :id="`${id}-typed`" v-model="typed" class="admin-input" autocomplete="off" autocapitalize="off" spellcheck="false" >
      </div>
      <div class="admin-dialog__buttons">
        <button ref="cancelButton" type="button" class="admin-button" @click="dialog?.close()">Cancel</button>
        <button type="submit" class="admin-button admin-button--danger" :disabled="!canConfirm">{{ action }}</button>
      </div>
    </form>
  </dialog>
</template>
