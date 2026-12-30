<script setup lang="ts">
import PrSide from "../components/PrSide.vue";
import HwFooter from "~/themes/hands-on/components/HwFooter.vue";
import HwHeader from "~/themes/hands-on/components/HwHeader.vue";
import HwMenu from "~/themes/hands-on/components/HwMenu.vue";
import { MARK } from "~/themes/hands-on/mark";
import PfMark from "~/themes/portfolio/components/PfMark.vue";
import "~/themes/shared/motion.css";
import "~/themes/hands-on/base.css";
import "~/themes/hands-on/chrome.css";
import "../tokens.css";
import "../fonts.css";
import "~/themes/portfolio/portfolio.css";

provide(MARK, PfMark);
const menuOpen = ref(false);
</script>

<template>
  <!-- Wide screens keep the profile beside the page; others get the usual header. -->
  <div class="hw-shell pf pr">
    <a href="#main" class="hw-skip">Skip to content</a>
    <HwHeader :menu-open="menuOpen" @open-menu="menuOpen = true" />
    <HwMenu :open="menuOpen" @close="menuOpen = false" />
    <PrSide />
    <div class="pr-page">
      <main id="main" class="hw-main">
        <slot />
      </main>
      <HwFooter />
    </div>
  </div>
</template>

<style>
.pr-page {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
@media (min-width: 1024px) {
  .hw-shell.pr {
    display: grid;
    grid-template-columns: 22rem minmax(0, 1fr);
  }
  .hw-shell.pr > .hw-header {
    display: none;
  }
  .hw-shell.pr .pr-page {
    min-height: 100vh;
  }
  .hw-shell.pr .hw-wrap {
    max-width: 78rem;
    margin-inline: 0;
    padding-inline: clamp(2rem, 4vw, 4rem);
  }
  .pr .pf-stick {
    top: 0;
  }
  :root:has(.hw-shell.pr) {
    scroll-padding-top: 1.5rem;
  }
  :root:has(.hw-shell.pr .pf-stick) {
    scroll-padding-top: 6rem;
  }
}
</style>
