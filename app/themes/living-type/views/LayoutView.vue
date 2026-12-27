<script setup lang="ts">
import { ref } from "vue";
import LtHeader from "../components/LtHeader.vue";
import LtMenu from "../components/LtMenu.vue";
import LtFooter from "../components/LtFooter.vue";
import "~/themes/shared/motion.css";
import "../tokens.css";
import "../fonts.css";
import "../chrome.css";

const menuOpen = ref(false);
</script>

<template>
  <div class="lt-shell">
    <a href="#main" class="lt-skip">Skip to content</a>
    <LtHeader :menu-open="menuOpen" @open-menu="menuOpen = true" />
    <LtMenu :open="menuOpen" @close="menuOpen = false" />
    <main id="main" class="lt-main">
      <slot />
    </main>
    <LtFooter />
  </div>
</template>
