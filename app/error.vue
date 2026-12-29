<script setup lang="ts">
import { defineAsyncComponent } from "vue";
import { useIsAdmin } from "~/composables/useIsAdmin";

defineProps<{ error: { statusCode: number; message?: string; url?: string } }>();

const isAdmin = useIsAdmin();

// Loaded on demand, so the admin stays out of the public pages' scripts. Unwrapped as in ThemedView.vue.
const AdminError = defineAsyncComponent(() => import("~/components/admin/AdminError.vue").then((mod) => mod.default));
</script>

<template>
  <AdminError v-if="isAdmin" :status-code="error.statusCode" />
  <ThemedView v-else name="error" :error="error" />
  <ThemeNotice v-if="!isAdmin" />
</template>
