<script setup lang="ts">
import type { Issue } from "#shared/types/admin";
import type { IssueMessages } from "~/utils/admin/issues";
import type { FieldNode } from "~/utils/admin/schemaFields";
import AdminErrors from "./AdminErrors.vue";
import AdminItemTools from "./AdminItemTools.vue";
import AdminList from "./AdminList.vue";

const props = defineProps<{ node: FieldNode; path: Issue["path"]; modelValue: unknown; issues: IssueMessages }>();
const emit = defineEmits<{ "update:modelValue": [value: unknown[]] }>();
</script>

<template>
  <AdminList v-bind="props" :new-item="() => ''" @update:model-value="emit('update:modelValue', $event)">
    <template #default="{ id, item, itemName, number, errors, tools, update }">
      <div class="admin-text-item">
        <label class="admin-text-item__label" :for="id"><span class="sr-only">{{ `${itemName} ` }}</span>{{ number }}</label>
        <component
          :is="node.itemKind === 'textarea' ? 'textarea' : 'input'"
          :id="id"
          class="admin-input"
          :rows="node.itemKind === 'textarea' ? 2 : undefined"
          :value="String(item ?? '')"
          :aria-invalid="errors.length ? 'true' : undefined"
          :aria-describedby="errors.length ? `${id}-error` : undefined"
          @input="update(($event.target as HTMLInputElement).value)"
        />
        <AdminItemTools v-bind="tools" />
        <AdminErrors :id="`${id}-error`" :messages="errors" />
      </div>
    </template>
  </AdminList>
</template>
