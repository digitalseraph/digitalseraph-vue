<script setup lang="ts">
import type { ContentRef } from "#shared/types/content";
import AdminEditor from "~/components/admin/AdminEditor.vue";
import { refPath } from "~/composables/useAdminApi";

const contentRef: ContentRef = { type: "resume" };
</script>

<template>
  <AdminEditor :key="refPath(contentRef)" :content-ref="contentRef" />
</template>
