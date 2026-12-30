<script setup lang="ts">
import HwShell from "~/themes/hands-on/components/HwShell.vue";
import { MARK } from "~/themes/hands-on/mark";
import XrMark from "../components/XrMark.vue";
import "../tokens.css";
import "../fonts.css";

provide(MARK, XrMark);
</script>

<template>
  <HwShell>
    <slot />
  </HwShell>
</template>
