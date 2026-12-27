<script setup lang="ts">
// Seeded from the payload so hydration matches the build; refreshed once mounted.
const year = useState("build-year", () => new Date().getFullYear());
onMounted(() => { year.value = new Date().getFullYear(); });

const resume = useResume();
const contact = computed(() => resume.value?.contact);
</script>

<template>
  <footer class="db-footer">
    <div class="db-wrap db-footer__bar">
      <p class="db-footer__name">David Miller <span class="db-footer__year">© {{ year }}</span></p>
      <ul v-if="contact" class="db-footer__links">
        <li>
          <a :href="`https://github.com/${contact.github}`" class="m-link" target="_blank" rel="noopener noreferrer">GitHub</a>
        </li>
        <li>
          <a :href="`https://linkedin.com/in/${contact.linkedin}`" class="m-link" target="_blank" rel="noopener noreferrer">LinkedIn</a>
        </li>
      </ul>
    </div>
  </footer>
</template>
