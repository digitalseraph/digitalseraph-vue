<script setup lang="ts">
defineProps<{ id: string; messages: string[] }>();
</script>

<template>
  <div v-if="messages.length" :id="id" class="admin-errors">
    <p v-for="message in messages" :key="message">{{ message }}</p>
  </div>
</template>
