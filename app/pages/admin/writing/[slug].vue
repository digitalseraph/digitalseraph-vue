<script setup lang="ts">
import { computed } from "vue";
import type { ContentRef } from "#shared/types/content";
import AdminEditor from "~/components/admin/AdminEditor.vue";
import { refPath } from "~/composables/useAdminApi";

const route = useRoute();
const contentRef = computed<ContentRef>(() => ({ type: "writing", slug: String(route.params.slug) }));
</script>

<template>
  <AdminEditor :key="refPath(contentRef)" :content-ref="contentRef" />
</template>
