<script setup lang="ts">
import HwShell from "~/themes/hands-on/components/HwShell.vue";
import { MARK } from "~/themes/hands-on/mark";
import PfMark from "~/themes/portfolio/components/PfMark.vue";
import "../tokens.css";
import "../fonts.css";
import "~/themes/portfolio/portfolio.css";

provide(MARK, PfMark);
</script>

<template>
  <HwShell class="pf">
    <slot />
  </HwShell>
</template>
