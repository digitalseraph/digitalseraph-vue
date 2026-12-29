<script setup lang="ts">
import { computed, ref, useId } from "vue";
import type { EditableItem } from "#shared/types/admin";
import { useAdminApi } from "~/composables/useAdminApi";
import { useDraftPreview } from "~/composables/useDraftPreview";
import { useItemEditor } from "~/composables/useItemEditor";
import { useLeaveGuard } from "~/composables/useLeaveGuard";
import { useSaveShortcut } from "~/composables/useSaveShortcut";
import { CONTENT_SCHEMAS } from "~/utils/admin/contentSchemas";
import { deleteLoss } from "~/utils/admin/editorMessages";
import { itemTitle } from "~/utils/admin/itemTitle";
import AdminCacheWarning from "./AdminCacheWarning.vue";
import AdminConfirm from "./AdminConfirm.vue";
import AdminErrors from "./AdminErrors.vue";
import AdminForm from "./AdminForm.vue";
import MarkdownEditor from "./MarkdownEditor.vue";
import PreviewPane from "./PreviewPane.vue";

/** Give each loaded item its own editor (`key`): the text field's undo and the stamps belong to one load. */
const props = defineProps<{ item: EditableItem }>();
const emit = defineEmits<{ discarded: [] }>();

const api = useAdminApi();
const { ref: contentRef, bodyMd: storedBody } = props.item;
const {
  data, bodyMd, issues, bodyIssues, valid, state, saveProblem, edit, flush, mayLeave,
  busy, problem, publishedAt, publishHold, canPublish, hasDiscard, canDiscard, publish, discard,
  hasDelete, canDelete, remove, hasDraft, isPublished,
  uploadStatus, uploadErrors, upload, onUploading, onUploadError, dismissUploadErrors,
} = useItemEditor(props.item, api);
const preview = storedBody === null ? null : useDraftPreview(bodyMd, api.preview);

const id = useId();
/** The question that is open. */
const asking = ref<"discard" | "delete" | null>(null);
const title = computed(() => itemTitle(contentRef, data.value));
const publishedTime = computed(
  () => publishedAt.value && new Date(publishedAt.value).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
);

const saveNow = () => void flush();
useSaveShortcut(saveNow);
useLeaveGuard(mayLeave);

function askToDiscard() {
  if (canDiscard.value) asking.value = "discard";
}
async function onDiscard() {
  asking.value = null;
  if (await discard()) emit("discarded");
}
function askToDelete() {
  if (canDelete.value) asking.value = "delete";
}
async function onDelete() {
  asking.value = null;
  // replace: Back would lead to an item that is gone.
  if (await remove()) await navigateTo("/admin", { replace: true });
}

defineExpose({ title, state, mayLeave });
</script>

<template>
  <!-- inert: what is typed during a discard or a delete would be lost. -->
  <div class="admin-item" :inert="busy === 'discard' || busy === 'delete'">
    <AdminForm
      :type="contentRef.type"
      :schema="CONTENT_SCHEMAS[contentRef.type]"
      :model-value="data"
      :issues="issues"
      @update:model-value="edit({ data: $event })"
      @valid="valid = $event"
    />
    <div v-if="preview" class="admin-split">
      <div>
        <MarkdownEditor
          :model-value="bodyMd"
          label="Body"
          :upload="upload"
          @update:model-value="edit({ bodyMd: $event })"
          @uploading="onUploading"
          @upload-error="onUploadError"
        />
        <AdminErrors :id="`${id}-body`" :messages="bodyIssues" role="alert" />
        <div v-if="uploadErrors.length" class="admin-upload-errors" role="alert">
          <p v-for="(error, index) in uploadErrors" :key="index">{{ error.message }}</p>
          <button type="button" class="admin-link" @click="dismissUploadErrors">Dismiss</button>
        </div>
        <p class="admin-upload-status" role="status">{{ uploadStatus }}</p>
      </div>
      <PreviewPane
        :content-ref="contentRef"
        :data="data"
        :body="preview.body.value"
        :error="preview.error.value"
        @save="saveNow"
      />
    </div>
  </div>

  <div class="admin-actions" role="group" aria-label="Publishing">
    <div class="admin-actions__notes">
      <p v-if="saveProblem" class="admin-problem" role="alert">{{ saveProblem }}</p>
      <p v-if="problem" class="admin-problem" role="alert">{{ problem }}</p>
      <p role="status">{{ publishedTime && `Published at ${publishedTime}` }}</p>
      <AdminCacheWarning />
      <p v-if="publishHold" :id="`${id}-hold`">{{ publishHold }}</p>
    </div>
    <div class="admin-actions__buttons">
      <!-- aria-disabled, not disabled: the focus stays on the button, and its reason can be read out. -->
      <button v-if="hasDelete" type="button" class="admin-button" :aria-disabled="!canDelete" @click="askToDelete">
        {{ busy === "delete" ? "Deleting" : "Delete" }}
      </button>
      <button v-if="hasDiscard" type="button" class="admin-button" :aria-disabled="!canDiscard" @click="askToDiscard">
        Discard draft
      </button>
      <button
        type="button"
        class="admin-button admin-button--primary"
        :aria-disabled="!canPublish"
        :aria-describedby="publishHold ? `${id}-hold` : undefined"
        @click="publish"
      >{{ busy === "publish" ? "Publishing" : "Publish" }}</button>
    </div>
  </div>
  <AdminConfirm
    v-if="asking === 'discard'"
    title="Discard the draft?"
    message="Every change since the last publish is lost. The published version stays as it is."
    action="Discard draft"
    @confirm="onDiscard"
    @cancel="asking = null"
  />
  <AdminConfirm
    v-if="asking === 'delete' && 'slug' in contentRef"
    :title="contentRef.type === 'work' ? 'Delete this project?' : 'Delete this post?'"
    :message="deleteLoss({ isPublished, hasDraft: hasDraft || state !== 'saved' })"
    action="Delete"
    :type-to-confirm="contentRef.slug"
    @confirm="onDelete"
    @cancel="asking = null"
  />
</template>
