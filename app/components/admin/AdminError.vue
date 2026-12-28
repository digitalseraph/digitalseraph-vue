<script setup lang="ts">
import AdminShell from "./AdminShell.vue";

defineProps<{ statusCode: number }>();
</script>

<template>
  <AdminShell>
    <div class="admin-error">
      <template v-if="statusCode === 404">
        <h1>Page not found</h1>
        <p>There is no admin page at this address. It may have been deleted or renamed.</p>
      </template>
      <template v-else>
        <h1>This page did not load</h1>
        <p>Something went wrong while opening it. Reload to try again, or go back to the list.</p>
      </template>
      <!-- external: a page load also clears the error and starts the app afresh. -->
      <NuxtLink to="/admin" external>Go to the content list</NuxtLink>
    </div>
  </AdminShell>
</template>
