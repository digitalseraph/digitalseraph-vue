<script setup lang="ts">
import type { Issue } from "#shared/types/admin";
import type { IssueMessages } from "~/utils/admin/issues";
import { emptyRecord, type FieldNode } from "~/utils/admin/schemaFields";
import AdminErrors from "./AdminErrors.vue";
import AdminFields from "./AdminFields.vue";
import AdminItemTools from "./AdminItemTools.vue";
import AdminList from "./AdminList.vue";

const props = defineProps<{ node: FieldNode; path: Issue["path"]; modelValue: unknown; issues: IssueMessages }>();
const emit = defineEmits<{ "update:modelValue": [value: unknown[]] }>();
</script>

<template>
  <AdminList
    v-bind="props"
    :new-item="() => emptyRecord(node.fields ?? [])"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <template #default="{ id, item, itemName, number, errors, tools, update }">
      <div
        class="admin-object-item"
        role="group"
        :aria-labelledby="id"
        :aria-describedby="errors.length ? `${id}-error` : undefined"
      >
        <div class="admin-object-item__head">
          <span :id="id" class="admin-object-item__title">{{ itemName }} {{ number }}</span>
          <AdminItemTools v-bind="tools" />
        </div>
        <AdminErrors :id="`${id}-error`" :messages="errors" />
        <AdminFields
          :fields="node.fields ?? []"
          :path="[...path, number - 1]"
          :model-value="item"
          :issues="issues"
          @update:model-value="update"
        />
      </div>
    </template>
  </AdminList>
</template>
