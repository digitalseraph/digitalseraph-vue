<script setup lang="ts">
import { ref, useTemplateRef } from "vue";
import { useAdminApi, type ItemType, type NewItem } from "~/composables/useAdminApi";
import AdminNewItemDialog from "./AdminNewItemDialog.vue";

const props = defineProps<{ type: ItemType }>();
const emit = defineEmits<{
  /** The list may be out of date: also after a cancel, since a create without an answer may have worked. */
  changed: [];
}>();

const NAMES = { work: "New project", writing: "New post" } as const;

const api = useAdminApi();
const opener = useTemplateRef("opener");
const isOpen = ref(false);

/** Here and not in the dialog, which can be closed before the answer comes. */
async function create(slug: string, item: NewItem): Promise<void> {
  try {
    await api.create(props.type, slug, item);
  } finally {
    if (!isOpen.value) emit("changed");
  }
}

function onClose() {
  isOpen.value = false;
  opener.value?.focus();
  emit("changed");
}
</script>

<template>
  <button ref="opener" type="button" class="admin-button" @click="isOpen = true">{{ NAMES[type] }}</button>
  <AdminNewItemDialog v-if="isOpen" :type="type" :name="NAMES[type]" :create="create" @close="onClose" />
</template>
