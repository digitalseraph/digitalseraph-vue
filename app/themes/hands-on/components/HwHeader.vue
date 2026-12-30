<script setup lang="ts">
import HwModeToggle from "./HwModeToggle.vue";
import HwThemePicker from "./HwThemePicker.vue";
import { HW_NAV } from "../nav";
import { isCurrentPath } from "~/utils/isCurrentPath";

defineProps<{ menuOpen: boolean }>();
defineEmits<{ (e: "open-menu"): void }>();
const route = useRoute();
</script>

<template>
  <header class="hw-header">
    <div class="hw-wrap hw-header__bar">
      <NuxtLink to="/" class="hw-wordmark">David Miller</NuxtLink>

      <nav aria-label="Primary" class="hw-nav">
        <NuxtLink
          v-for="item in HW_NAV"
          :key="item.to"
          :to="item.to"
          class="m-link hw-nav__link"
          :aria-current="isCurrentPath(route.path, item.to) ? 'page' : undefined"
        >{{ item.label }}</NuxtLink>
      </nav>

      <div class="hw-header__tools">
        <HwModeToggle />
        <HwThemePicker />
      </div>

      <button
        type="button"
        class="m-btn m-btn--secondary hw-menu-btn"
        aria-haspopup="dialog"
        :aria-expanded="menuOpen"
        @click="$emit('open-menu')"
      >Menu</button>
    </div>
  </header>
</template>
