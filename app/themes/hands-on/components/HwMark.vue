<script setup lang="ts">
import { inject } from "vue";
import { MARK, type MarkProps } from "../mark";

defineProps<MarkProps>();
const mark = inject(MARK, null);
</script>

<template>
  <div v-if="mark" class="hw-mark">
    <component :is="mark" v-bind="$props" />
  </div>
</template>

<style>
.hw-shell .hw-mark {
  min-width: 0;
}
</style>
