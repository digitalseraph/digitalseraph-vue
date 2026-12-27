<script setup lang="ts">
const props = defineProps<{ name: string }>();

// One span per letter so each can answer the pointer; words stay together so they stack below 640px.
const words = computed(() => props.name.split(/\s+/).filter(Boolean).map((w) => [...w]));
</script>

<template>
  <h1 class="lt-name">
    <span class="sr-only">{{ name }}</span>
    <span class="m-line" aria-hidden="true" style="--d: 0">
      <span class="lt-name__letters">
        <span v-for="(letters, w) in words" :key="w" class="lt-name__word">
          <span v-for="(l, i) in letters" :key="i" class="m-letter">{{ l }}</span>
        </span>
      </span>
    </span>
  </h1>
</template>

<style>
:root[data-theme-name="living-type"] .lt-name {
  margin: 0;
  color: var(--lt-ink);
  font-size: var(--lt-name);
  font-weight: 800;
  font-variation-settings: "opsz" 96;
  letter-spacing: -0.045em;
  line-height: 0.9;
}
:root[data-theme-name="living-type"] .lt-name__letters {
  display: flex;
  flex-wrap: wrap;
  column-gap: 0.22em;
}
:root[data-theme-name="living-type"] .lt-name__word {
  white-space: nowrap;
}
/* Below 640px "David" and "Miller" stack; from 640px up the name holds one line. */
@media (max-width: 639px) {
  :root[data-theme-name="living-type"] .lt-name__letters {
    flex-direction: column;
  }
}
@media (min-width: 640px) {
  :root[data-theme-name="living-type"] .lt-name__letters {
    flex-wrap: nowrap;
  }
}
</style>
