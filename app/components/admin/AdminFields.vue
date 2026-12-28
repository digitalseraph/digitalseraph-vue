<script setup lang="ts">
import type { Issue } from "#shared/types/admin";
import { asRecord, withField } from "~/utils/admin/formValues";
import type { IssueMessages } from "~/utils/admin/issues";
import { emptyRecord, type FieldNode } from "~/utils/admin/schemaFields";
import AdminField from "./AdminField.vue";

// The fields of one object: the whole form, a group, or one item of a list.
const props = defineProps<{ fields: FieldNode[]; path: Issue["path"]; modelValue: unknown; issues: IssueMessages }>();
const emit = defineEmits<{ "update:modelValue": [value: Record<string, unknown>] }>();

function update(field: FieldNode, value: unknown) {
  // An optional object that is not set yet starts with all its fields, so the ones still empty are reported as empty.
  const record = props.modelValue === undefined ? emptyRecord(props.fields) : asRecord(props.modelValue);
  emit("update:modelValue", withField(record, field, value));
}
</script>

<template>
  <AdminField
    v-for="field in fields"
    :key="field.key"
    :node="field"
    :path="[...path, field.key]"
    :model-value="asRecord(modelValue)[field.key]"
    :issues="issues"
    @update:model-value="update(field, $event)"
  />
</template>
