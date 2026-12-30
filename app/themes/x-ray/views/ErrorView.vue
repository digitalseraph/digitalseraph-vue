<script setup lang="ts">
import HwErrorPage from "~/themes/hands-on/components/HwErrorPage.vue";
import XrMark from "../components/XrMark.vue";
import "../tokens.css";
import "../fonts.css";

defineProps<{ error: { statusCode: number; message?: string; url?: string } }>();
</script>

<template>
  <HwErrorPage :error="error">
    <XrMark v-if="error.statusCode === 404" page="error" missing="page" />
  </HwErrorPage>
</template>
