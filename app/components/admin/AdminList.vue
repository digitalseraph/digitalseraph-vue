<script setup lang="ts">
import { computed, useId } from "vue";
import type { Issue } from "#shared/types/admin";
import { useAdminList } from "~/composables/useAdminList";
import { useDragReorder } from "~/composables/useDragReorder";
import { asList } from "~/utils/admin/formValues";
import { pathKey, type IssueMessages } from "~/utils/admin/issues";
import { itemNameFor, type FieldNode } from "~/utils/admin/schemaFields";
import AdminErrors from "./AdminErrors.vue";

// What both kinds of list share. The item slot draws one item and places its tools.
const props = defineProps<{
  node: FieldNode;
  path: Issue["path"];
  modelValue: unknown;
  issues: IssueMessages;
  /** Gives the value of an added item. */
  newItem: () => unknown;
}>();
const emit = defineEmits<{ "update:modelValue": [value: unknown[]] }>();

const id = useId();
const errorId = `${id}-error`;
const errors = computed(() => props.issues[pathKey(props.path)] ?? []);
const items = computed(() => asList(props.modelValue));
const itemName = computed(() => itemNameFor(props.node.label));
const noun = computed(() => itemName.value.toLowerCase());

const { listEl, addButton, announcement, keys, add, update, remove, move } = useAdminList({
  items: () => items.value,
  itemName: () => itemName.value,
  change: (next) => emit("update:modelValue", next),
});
const drag = useDragReorder(move);

const toolsFor = (index: number) => ({
  name: `${noun.value} ${index + 1}`,
  index,
  count: items.value.length,
  onMove: (to: number) => move(index, to),
  onRemove: () => remove(index),
  onDragstart: (event: DragEvent) => drag.start(event, index),
  onDragend: drag.end,
});
const dropSide = (index: number) => (drag.target.value?.index === index ? drag.target.value.side : undefined);
</script>

<template>
  <fieldset
    class="admin-group"
    :class="node.kind === 'objectList' ? 'admin-group--section' : 'admin-group--row'"
    :aria-describedby="errors.length ? errorId : undefined"
  >
    <legend>{{ node.label }}</legend>
    <AdminErrors :id="errorId" :messages="errors" />
    <ol v-if="items.length" ref="listEl" class="admin-list" role="list">
      <li
        v-for="(item, index) in items"
        :key="keys[index]"
        class="admin-list__item"
        :data-dragged="drag.from.value === index || undefined"
        :data-drop="dropSide(index)"
        @dragover="drag.dragOver($event, index)"
        @drop="drag.drop($event, index)"
      >
        <slot
          :id="`${id}-${keys[index]}`"
          :item="item"
          :item-name="itemName"
          :number="index + 1"
          :errors="issues[pathKey([...path, index])] ?? []"
          :tools="toolsFor(index)"
          :update="(value: unknown) => update(index, value)"
        />
      </li>
    </ol>
    <button ref="addButton" type="button" class="admin-group__add" @click="add(newItem())">Add {{ noun }}</button>
    <p class="sr-only" role="status">{{ announcement }}</p>
  </fieldset>
</template>
