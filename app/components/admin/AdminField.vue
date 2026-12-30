<script setup lang="ts">
import { computed, ref, useId } from "vue";
import type { Issue } from "#shared/types/admin";
import { canBeLeftOut, parseNumber } from "~/utils/admin/formValues";
import { pathKey, type IssueMessages } from "~/utils/admin/issues";
import { optionLabel, type FieldNode } from "~/utils/admin/schemaFields";
import AdminChoices from "./AdminChoices.vue";
import AdminErrors from "./AdminErrors.vue";
import AdminFields from "./AdminFields.vue";
import AdminObjectList from "./AdminObjectList.vue";
import AdminStringList from "./AdminStringList.vue";

const props = defineProps<{
  node: FieldNode;
  /** Where the value sits in the data, list indexes included: issues are keyed by it. */
  path: Issue["path"];
  modelValue: unknown;
  issues: IssueMessages;
}>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();

const id = useId();
const errorId = `${id}-error`;
const errors = computed(() => props.issues[pathKey(props.path)] ?? []);
const label = computed(() => (canBeLeftOut(props.node) ? `${props.node.label} (optional)` : props.node.label));
const control = computed(() => ({
  id,
  "aria-invalid": errors.value.length ? ("true" as const) : undefined,
  "aria-describedby": errors.value.length ? errorId : undefined,
}));

const text = computed(() => String(props.modelValue ?? ""));
// The text as typed stays in view while it still reads as the value: "007", or a trailing space.
const typedNumber = ref("");
const numberText = computed(() => (parseNumber(typedNumber.value) === props.modelValue ? typedNumber.value : text.value));
const isOnOffer = computed(() => props.node.options?.includes(text.value) ?? false);

const targetValue = (event: Event) => (event.target as HTMLInputElement).value;

function onNumber(event: Event) {
  typedNumber.value = targetValue(event);
  emit("update:modelValue", parseNumber(typedNumber.value));
}
</script>

<template>
  <AdminStringList
    v-if="node.kind === 'stringList'"
    v-bind="props"
    @update:model-value="emit('update:modelValue', $event)"
  />
  <AdminChoices
    v-else-if="node.kind === 'choices'"
    v-bind="props"
    @update:model-value="emit('update:modelValue', $event)"
  />
  <AdminObjectList
    v-else-if="node.kind === 'objectList'"
    v-bind="props"
    @update:model-value="emit('update:modelValue', $event)"
  />
  <fieldset v-else-if="node.kind === 'object'" class="admin-group admin-group--section" :aria-describedby="control['aria-describedby']">
    <legend>{{ label }}</legend>
    <AdminErrors :id="errorId" :messages="errors" />
    <AdminFields
      :fields="node.fields ?? []"
      :path="path"
      :model-value="modelValue"
      :issues="issues"
      @update:model-value="emit('update:modelValue', $event)"
    />
  </fieldset>
  <div v-else class="admin-field" :class="`admin-field--${node.kind}`">
    <label class="admin-field__label" :for="id">{{ label }}</label>
    <textarea
      v-if="node.kind === 'textarea'"
      v-bind="control"
      class="admin-input"
      rows="3"
      :value="text"
      @input="emit('update:modelValue', targetValue($event))"
    />
    <select
      v-else-if="node.kind === 'select'"
      v-bind="control"
      class="admin-input"
      :value="isOnOffer ? text : ''"
      @change="emit('update:modelValue', targetValue($event))"
    >
      <option v-if="!isOnOffer" value="" disabled>Choose one</option>
      <option v-for="option in node.options" :key="option" :value="option">{{ optionLabel(node, option) }}</option>
    </select>
    <input
      v-else-if="node.kind === 'boolean'"
      v-bind="control"
      class="admin-checkbox"
      type="checkbox"
      :checked="modelValue === true"
      @change="emit('update:modelValue', ($event.target as HTMLInputElement).checked)"
    >
    <!-- A text input: a number input hides what it cannot read, and changes its value on scroll. -->
    <input
      v-else-if="node.kind === 'number'"
      v-bind="control"
      class="admin-input"
      type="text"
      inputmode="decimal"
      :value="numberText"
      @input="onNumber"
    >
    <input
      v-else
      v-bind="control"
      class="admin-input"
      :type="node.kind"
      :value="text"
      @input="emit('update:modelValue', targetValue($event))"
    >
    <AdminErrors :id="errorId" :messages="errors" />
  </div>
</template>
