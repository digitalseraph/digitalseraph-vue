<script setup lang="ts">
import { computed, shallowRef, watch } from "vue";
import type { z } from "zod";
import type { Issue } from "#shared/types/admin";
import type { ContentType } from "#shared/types/content";
import { hasControl, issuesByPath, toIssues, valueAt } from "~/utils/admin/issues";
import { FIELD_HINTS, describeSchema } from "~/utils/admin/schemaFields";
import AdminFields from "./AdminFields.vue";

const props = defineProps<{
  schema: z.ZodObject;
  type: ContentType;
  modelValue: Record<string, unknown>;
  /** The server's issues for the data it was sent. Pass a new array for each answer, and the same one in between. */
  issues: Issue[];
}>();
const emit = defineEmits<{
  "update:modelValue": [value: Record<string, unknown>];
  /** The schema's own answer, also for the initial value. */
  valid: [valid: boolean];
}>();

const fields = computed(() => describeSchema(props.schema, FIELD_HINTS[props.type]));
const schemaIssues = computed(() => toIssues(props.schema.safeParse(props.modelValue).error?.issues ?? []));
const valid = computed(() => schemaIssues.value.length === 0);
watch(valid, (isValid) => emit("valid", isValid), { immediate: true });

// A server issue is about the value the field had when the answer came, so it shows only while the field still has it.
const answer = shallowRef<{ issue: Issue; about: string | undefined }[]>([]);
const currentValue = (issue: Issue) => JSON.stringify(valueAt(props.modelValue, issue.path));
watch(
  () => props.issues,
  (issues) => {
    answer.value = issues.map((issue) => ({ issue, about: currentValue(issue) }));
  },
  { immediate: true },
);
const serverIssues = computed(() =>
  answer.value.filter(({ issue, about }) => currentValue(issue) === about).map(({ issue }) => issue),
);

const allIssues = computed(() => [...schemaIssues.value, ...serverIssues.value]);
const byPath = computed(() => issuesByPath(allIssues.value));
const homeless = computed(() =>
  Object.entries(issuesByPath(allIssues.value.filter(({ path }) => !hasControl(fields.value, props.modelValue, path)))),
);
</script>

<template>
  <form class="admin-form" novalidate @submit.prevent>
    <div v-if="homeless.length" class="admin-form__issues" role="alert">
      <p>These problems belong to no field on this form.</p>
      <ul>
        <template v-for="[path, messages] in homeless" :key="path">
          <li v-for="message in messages" :key="message">{{ path ? `${path}: ${message}` : message }}</li>
        </template>
      </ul>
    </div>
    <AdminFields
      :fields="fields"
      :path="[]"
      :model-value="modelValue"
      :issues="byPath"
      @update:model-value="emit('update:modelValue', $event)"
    />
  </form>
</template>
