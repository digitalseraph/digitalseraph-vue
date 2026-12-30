<script setup lang="ts">
import { ref } from "vue";
import HwHeader from "./HwHeader.vue";
import HwMenu from "./HwMenu.vue";
import HwFooter from "./HwFooter.vue";
import "~/themes/shared/motion.css";
import "../base.css";
import "../chrome.css";

const menuOpen = ref(false);
</script>

<template>
  <div class="hw-shell">
    <a href="#main" class="hw-skip">Skip to content</a>
    <HwHeader :menu-open="menuOpen" @open-menu="menuOpen = true" />
    <HwMenu :open="menuOpen" @close="menuOpen = false" />
    <main id="main" class="hw-main">
      <slot />
    </main>
    <HwFooter />
  </div>
</template>
