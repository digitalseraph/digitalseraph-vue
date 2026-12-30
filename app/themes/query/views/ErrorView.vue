<script setup lang="ts">
import HwErrorPage from "~/themes/hands-on/components/HwErrorPage.vue";
import QrMark from "../components/QrMark.vue";
import "../tokens.css";
import "../fonts.css";

defineProps<{ error: { statusCode: number; message?: string; url?: string } }>();
const { path } = useRoute();
</script>

<template>
  <HwErrorPage :error="error">
    <template v-if="error.statusCode === 404">
      <p class="qr-query qr-missing"><span><b>select</b> page <b>from</b> site <b>where</b> path = "{{ path }}"</span><strong class="qr-query__answer">0 rows</strong></p>
      <QrMark page="error" />
    </template>
  </HwErrorPage>
</template>

<style>
.hw-shell .qr-missing {
  margin: 0 0 2rem;
  overflow-wrap: anywhere;
}
</style>
