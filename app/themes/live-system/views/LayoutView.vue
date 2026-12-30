<script setup lang="ts">
import HwShell from "~/themes/hands-on/components/HwShell.vue";
import { MARK } from "~/themes/hands-on/mark";
import LsMark from "../components/LsMark.vue";
import "../tokens.css";
import "../fonts.css";

provide(MARK, LsMark);
</script>

<template>
  <HwShell>
    <slot />
  </HwShell>
</template>
