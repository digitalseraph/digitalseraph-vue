<script setup lang="ts">
// Seeded from the payload so hydration matches the build; refreshed once mounted.
const year = useState("build-year", () => new Date().getFullYear());
onMounted(() => { year.value = new Date().getFullYear(); });
</script>

<template>
  <footer class="border-t border-[var(--line)] mt-32 py-10 text-center font-mono text-mono text-[var(--text-dim)]">
    <div>— © {{ year }} david miller —</div>
    <div class="mt-2">
      <a href="https://github.com/digitalseraph" target="_blank" rel="noopener noreferrer" class="inline-flex items-center min-h-[44px] px-2 hover:text-[var(--accent)] transition-colors">github</a>
      <span aria-hidden="true">·</span>
      <NuxtLink to="/contact" class="inline-flex items-center min-h-[44px] px-2 hover:text-[var(--accent)] transition-colors">contact</NuxtLink>
    </div>
  </footer>
</template>
