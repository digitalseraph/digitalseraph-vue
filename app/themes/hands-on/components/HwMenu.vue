<script setup lang="ts">
import HwModeToggle from "./HwModeToggle.vue";
import HwThemePicker from "./HwThemePicker.vue";
import { HW_NAV } from "../nav";
import { isCurrentPath } from "~/utils/isCurrentPath";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ (e: "close"): void }>();

const route = useRoute();
const { panel, panelId } = useMenuDialog(() => props.open, () => emit("close"));
</script>

<template>
  <div v-if="open" :id="panelId" ref="panel" role="dialog" aria-modal="true" aria-label="Menu" class="hw-menu">
    <div class="hw-wrap hw-menu__top">
      <span class="hw-wordmark">David Miller</span>
      <button type="button" class="m-btn m-btn--secondary" @click="$emit('close')">Close</button>
    </div>
    <nav aria-label="Menu" class="hw-wrap hw-menu__nav">
      <NuxtLink
        v-for="item in HW_NAV"
        :key="item.to"
        :to="item.to"
        class="m-link hw-menu__link"
        :aria-current="isCurrentPath(route.path, item.to) ? 'page' : undefined"
        @click="$emit('close')"
      >{{ item.label }}</NuxtLink>
    </nav>
    <div class="hw-wrap hw-menu__tools">
      <HwThemePicker placement="up" @picked="$emit('close')" />
      <HwModeToggle />
    </div>
  </div>
</template>
