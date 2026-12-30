<script setup lang="ts">
defineProps<{ id: string; title: string }>();
</script>

<template>
  <section :id="id" class="pf-section" :aria-labelledby="`${id}-title`">
    <h2 :id="`${id}-title`" class="pf-h2">{{ title }}</h2>
    <div class="pf-section__body"><slot /></div>
  </section>
</template>
