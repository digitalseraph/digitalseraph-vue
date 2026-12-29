<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, useTemplateRef, watch } from "vue";
import { refPath, statusOf, type ItemType, type NewItem } from "~/composables/useAdminApi";
import { CREATED_NOT_OPENED, checkNewItem, createFailure, localDate, suggestSlug, type NewItemErrors } from "~/utils/admin/newItem";
import AdminErrors from "./AdminErrors.vue";

/** Shown as long as it is mounted: take it away on `close`. */
const props = defineProps<{
  type: ItemType;
  name: string;
  /** Rejects when it is not known that the item was created. */
  create: (slug: string, item: NewItem) => Promise<void>;
}>();
const emit = defineEmits<{ close: [] }>();

const id = useId();
const dialog = useTemplateRef("dialog");
const titleField = useTemplateRef("titleField");
const slugField = useTemplateRef("slugField");
const closeButton = useTemplateRef("closeButton");
/** One day for the slug and the item, also when midnight passes while this is open. */
const today = localDate(new Date());
const title = ref("");
/** Null until the author edits the slug; it follows the title until then. */
const ownSlug = ref<string | null>(null);
const slug = computed({
  get: () => ownSlug.value ?? suggestSlug(props.type, title.value, today),
  set: (typed) => (ownSlug.value = typed),
});
const needsOwnSlug = computed(() => !!title.value.trim() && !slug.value && ownSlug.value === null);
const errors = shallowRef<NewItemErrors>({});
/** The field that the focus moves to. That reads its error, so the error is not announced as well. */
const readByFocus = ref<"title" | "slug" | null>(null);
/** "creating" lasts until the editor is there, so nothing is created twice. "created": the editor did not open. */
const phase = ref<"editing" | "creating" | "created">("editing");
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

const roleOf = (field: "title" | "slug") => (readByFocus.value === field ? undefined : "alert");

async function show(found: NewItemErrors): Promise<void> {
  const wrong = found.title ? "title" : found.slug ? "slug" : null;
  const field = { title: titleField, slug: slugField }[wrong ?? "title"].value;
  readByFocus.value = field === document.activeElement ? null : wrong;
  errors.value = found;
  await nextTick();
  if (wrong) field?.focus();
}

/** Why the item was not created, or null when it was. */
async function send({ title, slug }: { title: string; slug: string }): Promise<NewItemErrors | null> {
  try {
    await props.create(slug, { title, today });
    return null;
  } catch (error) {
    return createFailure(statusOf(error));
  }
}

/** Whether the page went to the editor of the new item. */
async function openEditor(slug: string): Promise<boolean> {
  try {
    // The router answers with a failure when something else stopped it.
    return !(await navigateTo(`/admin/${refPath({ type: props.type, slug })}`));
  } catch {
    return false;
  }
}

async function submit(): Promise<void> {
  if (phase.value !== "editing") return;
  const sent = { title: title.value.trim(), slug: slug.value.trim() };
  const problems = checkNewItem(sent);
  if (Object.keys(problems).length) return show(problems);
  phase.value = "creating";
  errors.value = {};
  const failure = await send(sent);
  // Closed meanwhile: the author is elsewhere by now, and the list has the item.
  if (isGone) return;
  if (failure) {
    phase.value = "editing";
    return show(failure);
  }
  if ((await openEditor(sent.slug)) || isGone) return;
  phase.value = "created";
  await show({ form: CREATED_NOT_OPENED });
  // The button that was pressed is gone.
  closeButton.value?.focus();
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
          :readonly="phase !== 'editing'"
          :aria-invalid="errors.title ? 'true' : undefined"
          :aria-describedby="errors.title ? `${id}-title-error` : undefined"
        >
        <AdminErrors :id="`${id}-title-error`" :messages="errors.title ? [errors.title] : []" :role="roleOf('title')" />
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
          :readonly="phase !== 'editing'"
          :aria-invalid="errors.slug ? 'true' : undefined"
          :aria-describedby="errors.slug ? `${id}-slug-error ${id}-slug-note` : `${id}-slug-note`"
        >
        <AdminErrors :id="`${id}-slug-error`" :messages="errors.slug ? [errors.slug] : []" :role="roleOf('slug')" />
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
        <button ref="closeButton" type="button" class="admin-button" @click="dialog?.close()">
          {{ phase === "created" ? "Close" : "Cancel" }}
        </button>
        <button
          v-if="phase !== 'created'"
          type="submit"
          class="admin-button admin-button--primary"
          :aria-disabled="phase === 'creating'"
        >
          {{ phase === "creating" ? "Creating" : "Create" }}
        </button>
      </div>
    </form>
  </dialog>
</template>
