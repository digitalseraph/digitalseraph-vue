<script setup lang="ts">
import DbModeToggle from "./DbModeToggle.vue";
import DbThemePicker from "./DbThemePicker.vue";
import { DB_NAV } from "../nav";
import { isCurrentPath } from "~/utils/isCurrentPath";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ (e: "close"): void }>();

const route = useRoute();
const { panel, panelId } = useMenuDialog(() => props.open, () => emit("close"));
</script>

<template>
  <div v-if="open" :id="panelId" ref="panel" role="dialog" aria-modal="true" aria-label="Menu" class="db-menu">
    <div class="db-wrap db-menu__top">
      <span class="db-wordmark">David Miller</span>
      <button type="button" class="m-btn m-btn--secondary" @click="$emit('close')">Close</button>
    </div>
    <nav aria-label="Menu" class="db-wrap db-menu__nav">
      <NuxtLink
        v-for="item in DB_NAV"
        :key="item.to"
        :to="item.to"
        class="m-link db-menu__link"
        :aria-current="isCurrentPath(route.path, item.to) ? 'page' : undefined"
        @click="$emit('close')"
      >{{ item.label }}</NuxtLink>
    </nav>
    <div class="db-wrap db-menu__tools">
      <DbThemePicker placement="up" @picked="$emit('close')" />
      <DbModeToggle />
    </div>
  </div>
</template>
