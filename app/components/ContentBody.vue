<script setup lang="ts">
import { computed } from "vue";
import { toHast } from "minimark/hast";
import type { MDCRoot } from "@nuxtjs/mdc";
import MDCRenderer from "@nuxtjs/mdc/runtime/components/MDCRenderer.vue";
import type { MinimarkBody } from "#shared/types/content";

const props = defineProps<{ value: { body: MinimarkBody } }>();

// The stored minimark body as a HAST tree, as the file-based site rendered it (the toc is not part of it).
const hast = computed(
  () => toHast({ type: "minimark", value: props.value.body.value } as Parameters<typeof toHast>[0]) as MDCRoot,
);
</script>

<template>
  <MDCRenderer :body="hast" tag="div" />
</template>
