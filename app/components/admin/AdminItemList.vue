<script setup lang="ts">
import type { AdminListItem } from "#shared/types/admin";
import { refPath, type ItemType } from "~/composables/useAdminApi";
import { itemTitle } from "~/utils/admin/itemTitle";

const props = defineProps<{ type: ItemType; items: readonly AdminListItem[] }>();

const EMPTY = { work: "There are no projects yet.", writing: "There are no posts yet." } as const;

const refOf = ({ slug }: AdminListItem) => ({ type: props.type, slug });
function statusText({ status, hasDraft }: AdminListItem): string {
  if (status === "draft") return "Draft";
  return hasDraft ? "Published, with changes" : "Published";
}
</script>

<template>
  <p v-if="!items.length" class="admin-items__empty">{{ EMPTY[type] }}</p>
  <!-- role: Safari takes a list without bullets for no list. -->
  <ul v-else class="admin-items" role="list">
    <li v-for="item in items" :key="item.slug" class="admin-items__row">
      <!-- No prefetch: an editor is large, and most of the list is never opened. -->
      <NuxtLink :to="`/admin/${refPath(refOf(item))}`" :prefetch="false" class="admin-items__title">{{
        itemTitle(refOf(item), { title: item.title })
      }}</NuxtLink>
      <span class="admin-items__status" :class="{ 'admin-items__status--open': item.hasDraft }">{{ statusText(item) }}</span>
      <!-- As stored: a Date could move it by a day. -->
      <span class="admin-items__date">{{ item.date }}</span>
    </li>
  </ul>
</template>
