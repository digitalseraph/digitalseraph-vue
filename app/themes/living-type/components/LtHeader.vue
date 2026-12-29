<script setup lang="ts">
import LtModeToggle from "./LtModeToggle.vue";
import LtThemePicker from "./LtThemePicker.vue";
import { LT_NAV } from "../nav";
import { isCurrentPath } from "~/utils/isCurrentPath";

defineProps<{ menuOpen: boolean }>();
defineEmits<{ (e: "open-menu"): void }>();
const route = useRoute();
</script>

<template>
  <header class="lt-header">
    <div class="lt-wrap lt-header__bar">
      <NuxtLink to="/" class="lt-wordmark">David Miller</NuxtLink>

      <nav aria-label="Primary" class="lt-nav">
        <NuxtLink
          v-for="item in LT_NAV"
          :key="item.to"
          :to="item.to"
          class="m-link lt-nav__link"
          :aria-current="isCurrentPath(route.path, item.to) ? 'page' : undefined"
        >{{ item.label }}</NuxtLink>
      </nav>

      <div class="lt-header__tools">
        <LtModeToggle />
        <LtThemePicker />
      </div>

      <button
        type="button"
        class="m-btn m-btn--secondary lt-menu-btn"
        aria-haspopup="dialog"
        :aria-expanded="menuOpen"
        @click="$emit('open-menu')"
      >Menu</button>
    </div>
  </header>
</template>
