<script setup lang="ts">
import DbModeToggle from "./DbModeToggle.vue";
import DbThemePicker from "./DbThemePicker.vue";
import { DB_NAV } from "../nav";
import { isCurrentPath } from "~/utils/isCurrentPath";

defineProps<{ menuOpen: boolean }>();
defineEmits<{ (e: "open-menu"): void }>();
const route = useRoute();
</script>

<template>
  <header class="db-header">
    <div class="db-wrap db-header__bar">
      <NuxtLink to="/" class="db-wordmark">David Miller</NuxtLink>

      <nav aria-label="Primary" class="db-nav">
        <NuxtLink
          v-for="item in DB_NAV"
          :key="item.to"
          :to="item.to"
          class="m-link db-nav__link"
          :aria-current="isCurrentPath(route.path, item.to) ? 'page' : undefined"
        >{{ item.label }}</NuxtLink>
      </nav>

      <div class="db-header__tools">
        <DbModeToggle />
        <DbThemePicker />
      </div>

      <button
        type="button"
        class="m-btn m-btn--secondary db-menu-btn"
        aria-haspopup="dialog"
        :aria-expanded="menuOpen"
        @click="$emit('open-menu')"
      >Menu</button>
    </div>
  </header>
</template>
