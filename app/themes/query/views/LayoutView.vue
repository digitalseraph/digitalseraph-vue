<script setup lang="ts">
import HwShell from "~/themes/hands-on/components/HwShell.vue";
import { MARK } from "~/themes/hands-on/mark";
import QrMark from "../components/QrMark.vue";
import "../tokens.css";
import "../fonts.css";

provide(MARK, QrMark);
</script>

<template>
  <HwShell>
    <slot />
  </HwShell>
</template>
