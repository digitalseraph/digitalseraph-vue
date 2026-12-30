<script setup lang="ts">
import HwErrorPage from "~/themes/hands-on/components/HwErrorPage.vue";
import "../tokens.css";
import "../fonts.css";
import "~/themes/portfolio/portfolio.css";

defineProps<{ error: { statusCode: number; message?: string; url?: string } }>();
</script>

<template>
  <HwErrorPage class="pf" :error="error" />
</template>
