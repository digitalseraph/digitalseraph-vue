<script setup lang="ts">
import HwErrorPage from "~/themes/hands-on/components/HwErrorPage.vue";
import BhMark from "../components/BhMark.vue";
import "../tokens.css";
import "../fonts.css";

defineProps<{ error: { statusCode: number; message?: string; url?: string } }>();
</script>

<template>
  <HwErrorPage :error="error">
    <BhMark page="error" />
  </HwErrorPage>
</template>
