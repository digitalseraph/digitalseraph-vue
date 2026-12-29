<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef } from "vue";
import type { ContentRef } from "#shared/types/content";
import { useAdminApi } from "~/composables/useAdminApi";
import { useCacheWarning } from "~/composables/useCacheWarning";
import { useEditableItem } from "~/composables/useEditableItem";
import { itemTitle } from "~/utils/admin/itemTitle";
import AdminItemEditor from "./AdminItemEditor.vue";
import AdminShell from "./AdminShell.vue";
import AdminStatus from "./AdminStatus.vue";

/** Give each item its own page (`key`): the item is loaded once. */
const props = defineProps<{ contentRef: ContentRef }>();

const api = useAdminApi();
const { item, failure, load } = useEditableItem(props.contentRef, api);
const cache = useCacheWarning(api);
const editor = useTemplateRef<InstanceType<typeof AdminItemEditor>>("editor");
const heading = useTemplateRef("heading");
/** Counts the loads, so that each one starts a new editor. */
const round = ref(0);
const wasDiscarded = ref(false);

const title = computed(() => editor.value?.title ?? itemTitle(props.contentRef));
const loadStatus = computed(() => {
  if (!item.value && !failure.value) return "Loading";
  return wasDiscarded.value ? "Draft discarded" : "";
});

async function onDiscarded() {
  wasDiscarded.value = true;
  round.value += 1;
  await load();
  // The button that had the focus is gone.
  await nextTick();
  heading.value?.focus();
}
const beforeSignOut = async () => (await editor.value?.mayLeave()) ?? true;
</script>

<template>
  <AdminShell :before-sign-out="beforeSignOut">
    <template #status><AdminStatus v-if="editor" :state="editor.state" /></template>

    <h1 ref="heading" tabindex="-1">{{ title }}</h1>
    <p class="admin-load" role="status">{{ loadStatus }}</p>
    <AdminItemEditor v-if="item" :key="round" ref="editor" :item="item" :cache="cache" @discarded="onDiscarded" />
    <div v-else-if="failure === 'missing'" class="admin-error">
      <p role="alert">This item does not exist. It may have been deleted.</p>
      <NuxtLink to="/admin">Go to the content list</NuxtLink>
    </div>
    <div v-else-if="failure" class="admin-error">
      <p role="alert">This item did not load. Check the connection, then try again.</p>
      <button type="button" class="admin-button" @click="load">Try again</button>
    </div>
  </AdminShell>
</template>
