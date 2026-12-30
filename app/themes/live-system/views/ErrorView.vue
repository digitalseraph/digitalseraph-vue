<script setup lang="ts">
import HwErrorPage from "~/themes/hands-on/components/HwErrorPage.vue";
import LsCanvas from "../components/LsCanvas.vue";
import { MISSING_PAGE } from "../engine/scenes";
import "../tokens.css";
import "../fonts.css";

defineProps<{ error: { statusCode: number; message?: string; url?: string } }>();
</script>

<template>
  <HwErrorPage :error="error">
    <LsCanvas v-if="error.statusCode === 404" v-slot="live" :scene="MISSING_PAGE" class="ls-missing">
      <p class="ls-mark__bar">
        <button v-if="!live.isCalm.value" type="button" class="m-btn m-btn--secondary" @click="live.isPaused.value = !live.isPaused.value">
          {{ live.isPaused.value ? "Play" : "Pause" }}
        </button>
        The server of this page is off, and it is not coming back.
      </p>
    </LsCanvas>
  </HwErrorPage>
</template>

<style>
.ls-missing {
  --ls-height: clamp(14rem, 30vw, 22rem);
}
</style>
