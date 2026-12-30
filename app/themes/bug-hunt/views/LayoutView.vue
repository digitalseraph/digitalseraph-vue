<script setup lang="ts">
import HwShell from "~/themes/hands-on/components/HwShell.vue";
import { MARK } from "~/themes/hands-on/mark";
import BhMark from "../components/BhMark.vue";
import "../tokens.css";
import "../fonts.css";

provide(MARK, BhMark);
</script>

<template>
  <HwShell>
    <slot />
  </HwShell>
</template>
