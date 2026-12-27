<script setup lang="ts">
import { ref } from "vue";
import DbHeader from "../components/DbHeader.vue";
import DbMenu from "../components/DbMenu.vue";
import DbFooter from "../components/DbFooter.vue";
import "~/themes/shared/motion.css";
import "../tokens.css";
import "../fonts.css";
import "../chrome.css";

const menuOpen = ref(false);
</script>

<template>
  <div class="db-shell">
    <a href="#main" class="db-skip">Skip to content</a>
    <DbHeader :menu-open="menuOpen" @open-menu="menuOpen = true" />
    <DbMenu :open="menuOpen" @close="menuOpen = false" />
    <main id="main" class="db-main">
      <slot />
    </main>
    <DbFooter />
  </div>
</template>
