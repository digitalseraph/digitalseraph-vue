<script setup lang="ts">
import LtModeToggle from "./LtModeToggle.vue";
import LtThemePicker from "./LtThemePicker.vue";
import { LT_NAV } from "../nav";
import { isCurrentPath } from "~/utils/isCurrentPath";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ (e: "close"): void }>();

const route = useRoute();
const { panel, panelId } = useMenuDialog(() => props.open, () => emit("close"));
</script>

<template>
  <div v-if="open" :id="panelId" ref="panel" role="dialog" aria-modal="true" aria-label="Menu" class="lt-menu">
    <div class="lt-wrap lt-menu__top">
      <span class="lt-wordmark">David Miller</span>
      <button type="button" class="m-btn m-btn--secondary" @click="$emit('close')">Close</button>
    </div>
    <nav aria-label="Menu" class="lt-wrap lt-menu__nav">
      <NuxtLink
        v-for="item in LT_NAV"
        :key="item.to"
        :to="item.to"
        class="m-link lt-menu__link"
        :aria-current="isCurrentPath(route.path, item.to) ? 'page' : undefined"
        @click="$emit('close')"
      >{{ item.label }}</NuxtLink>
    </nav>
    <div class="lt-wrap lt-menu__tools">
      <LtThemePicker placement="up" @picked="$emit('close')" />
      <LtModeToggle />
    </div>
  </div>
</template>
