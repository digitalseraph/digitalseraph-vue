<script setup lang="ts">
import PfResult from "./PfResult.vue";
import PfShow from "./PfShow.vue";
import type { MarkProps } from "~/themes/hands-on/mark";

defineProps<MarkProps>();
</script>

<template>
  <!-- Only a project has something to show; the other pages keep to their title. -->
  <div v-if="page === 'workDetail' && slug" class="pf-mark">
    <PfShow :slug="slug" :stack="stack ?? []" />
    <PfResult :slug="slug" />
  </div>
</template>

<style>
.pf-mark {
  display: grid;
  gap: 1rem;
}
</style>
