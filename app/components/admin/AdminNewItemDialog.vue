<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, useTemplateRef, watch } from "vue";
import { refPath, statusOf, type ItemType } from "~/composables/useAdminApi";
import { checkNewItem, createFailure, suggestSlug, type NewItemErrors } from "~/utils/admin/newItem";
import AdminErrors from "./AdminErrors.vue";

/** Shown as long as it is mounted: take it away on `close`. */
const props = defineProps<{
  type: ItemType;
  name: string;
  /** Rejects when it is not known that the item was created. */
  create: (slug: string, title: string) => Promise<void>;
}>();
const emit = defineEmits<{ close: [] }>();

const id = useId();
const dialog = useTemplateRef("dialog");
const titleField = useTemplateRef("titleField");
const slugField = useTemplateRef("slugField");
const title = ref("");
/** Null until the author edits the slug; it follows the title until then. */
const ownSlug = ref<string | null>(null);
const slug = computed({
  get: () => ownSlug.value ?? suggestSlug(props.type, title.value, new Date()),
  set: (typed) => (ownSlug.value = typed),
});
const needsOwnSlug = computed(() => !!title.value.trim() && !slug.value && ownSlug.value === null);
const errors = shallowRef<NewItemErrors>({});
const isSending = ref(false);
let isGone = false;

onMounted(() => {
  dialog.value?.showModal();
  titleField.value?.focus();
});
onBeforeUnmount(() => {
  isGone = true;
});

// An error is about what was sent, so it goes when its field changes.
watch(title, () => (errors.value = { slug: errors.value.slug }));
watch(slug, () => (errors.value = { title: errors.value.title }));

async function show(found: NewItemErrors): Promise<void> {
  errors.value = found;
  await nextTick();
  if (found.title) titleField.value?.focus();
  else if (found.slug) slugField.value?.focus();
}

/** Why the item was not created, or null when it was. */
async function send(sent: { title: string; slug: string }): Promise<NewItemErrors | null> {
  isSending.value = true;
  errors.value = {};
  try {
    await props.create(sent.slug, sent.title);
    return null;
  } catch (error) {
    return createFailure(statusOf(error));
  } finally {
    isSending.value = false;
  }
}

async function submit(): Promise<void> {
  if (isSending.value) return;
  const sent = { title: title.value.trim(), slug: slug.value.trim() };
  const problems = checkNewItem(sent);
  if (Object.keys(problems).length) return show(problems);
  const failure = await send(sent);
  // Closed meanwhile: the author is elsewhere by now, and the list has the item.
  if (isGone) return;
  if (failure) return show(failure);
  await navigateTo(`/admin/${refPath({ type: props.type, slug: sent.slug })}`);
}
</script>

<template>
  <dialog ref="dialog" class="admin-dialog" :aria-labelledby="`${id}-name`" @close="emit('close')">
    <!-- novalidate: the page says what is wrong itself, next to the field. -->
    <form novalidate @submit.prevent="submit">
      <h2 :id="`${id}-name`">{{ name }}</h2>
      <div class="admin-dialog__field">
        <label :for="`${id}-title`">Title</label>
        <input
          :id="`${id}-title`"
          ref="titleField"
          v-model="title"
          class="admin-input"
          autocomplete="off"
          :readonly="isSending"
          :aria-invalid="errors.title ? 'true' : undefined"
          :aria-describedby="errors.title ? `${id}-title-error` : undefined"
        >
        <AdminErrors :id="`${id}-title-error`" :messages="errors.title ? [errors.title] : []" />
      </div>
      <div class="admin-dialog__field">
        <label :for="`${id}-slug`">Slug</label>
        <input
          :id="`${id}-slug`"
          ref="slugField"
          v-model="slug"
          class="admin-input"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          :readonly="isSending"
          :aria-invalid="errors.slug ? 'true' : undefined"
          :aria-describedby="errors.slug ? `${id}-slug-error ${id}-slug-note` : `${id}-slug-note`"
        >
        <AdminErrors :id="`${id}-slug-error`" :messages="errors.slug ? [errors.slug] : []" />
        <p :id="`${id}-slug-note`" class="admin-dialog__note" role="status">
          {{
            needsOwnSlug
              ? "The title has no letter or digit that a slug can use. Type the slug yourself."
              : "The last part of the address. You cannot change it later."
          }}
        </p>
      </div>
      <p v-if="errors.form" class="admin-problem" role="alert">{{ errors.form }}</p>
      <div class="admin-dialog__buttons">
        <button type="button" class="admin-button" @click="dialog?.close()">Cancel</button>
        <button type="submit" class="admin-button admin-button--primary" :aria-disabled="isSending">
          {{ isSending ? "Creating" : "Create" }}
        </button>
      </div>
    </form>
  </dialog>
</template>
