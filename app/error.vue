<script setup lang="ts">
defineProps<{ error: { statusCode: number; message?: string; url?: string } }>();
</script>

<template>
  <ThemedView name="error" :error="error" />
</template>
