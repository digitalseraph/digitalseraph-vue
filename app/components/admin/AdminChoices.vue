<script setup lang="ts">
import { computed, useId } from "vue";
import type { Issue } from "#shared/types/admin";
import { pathKey, type IssueMessages } from "~/utils/admin/issues";
import { optionLabel, type FieldNode } from "~/utils/admin/schemaFields";
import AdminErrors from "./AdminErrors.vue";

/** Some of a fixed set. A value that was never saved means all of them. */
const props = defineProps<{ node: FieldNode; path: Issue["path"]; modelValue: unknown; issues: IssueMessages }>();
const emit = defineEmits<{ "update:modelValue": [value: string[]] }>();

const id = useId();
const errors = computed(() => props.issues[pathKey(props.path)] ?? []);
const options = computed(() => props.node.options ?? []);
const isChosen = (option: string): boolean => !Array.isArray(props.modelValue) || props.modelValue.includes(option);
const describedBy = computed(() => [props.node.help && `${id}-help`, errors.value.length && `${id}-error`].filter(Boolean).join(" ") || undefined);

// In the order of the options, whatever the order of the clicks.
const toggle = (option: string): void => emit("update:modelValue", options.value.filter((o) => (o === option ? !isChosen(o) : isChosen(o))));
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
