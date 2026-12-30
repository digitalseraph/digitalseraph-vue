<script setup lang="ts">
import { computed, useId } from "vue";
import type { Issue } from "#shared/types/admin";
import { pathKey, type IssueMessages } from "~/utils/admin/issues";
import { optionLabel, type FieldNode } from "~/utils/admin/schemaFields";
import AdminErrors from "./AdminErrors.vue";

/** Some of a fixed set. A value that was never saved means all of them. */
const props = defineProps<{ node: FieldNode; path: Issue["path"]; modelValue: unknown; issues: IssueMessages }>();
const emit = defineEmits<{ "update:modelValue": [value: string[] | undefined] }>();

const id = useId();
// Also what is wrong with one entry, such as a choice that no longer exists: it has no box of its own.
const errors = computed(() => {
  const key = pathKey(props.path);
  const own = Object.entries(props.issues).filter(([path]) => path === key || path.startsWith(`${key}.`));
  return [...new Set(own.flatMap(([, messages]) => messages))];
});
const options = computed(() => props.node.options ?? []);
const isChosen = (option: string): boolean => !Array.isArray(props.modelValue) || props.modelValue.includes(option);
const describedBy = computed(() => [props.node.help && `${id}-help`, errors.value.length && `${id}-error`].filter(Boolean).join(" ") || undefined);

/** In the order of the options. With all of them there is no list, so that a later one counts too. */
function toggle(option: string): void {
  const next = options.value.filter((o) => (o === option ? !isChosen(o) : isChosen(o)));
  emit("update:modelValue", next.length === options.value.length ? undefined : next);
}
</script>

<template>
  <fieldset class="admin-group admin-group--section" :aria-describedby="describedBy">
    <legend>{{ node.label }}</legend>
    <p v-if="node.help" :id="`${id}-help`" class="admin-choices__help">{{ node.help }}</p>
    <AdminErrors :id="`${id}-error`" :messages="errors" />
    <div class="admin-choices">
      <label v-for="option in options" :key="option" class="admin-choices__item">
        <input type="checkbox" class="admin-checkbox" :checked="isChosen(option)" @change="toggle(option)">
        {{ optionLabel(node, option) }}
      </label>
    </div>
  </fieldset>
</template>
