<script setup lang="ts">
import DbBoard from "../components/DbBoard.vue";

const COPIED_MS = 2000;

const resume = useResume();
const contact = computed(() => resume.value?.contact);
const mailto = computed(() => (contact.value ? `mailto:${contact.value.email}` : undefined));

// The live region is always mounted: regions inserted already filled are often skipped by screen readers.
const status = ref("");
let timer: ReturnType<typeof setTimeout> | undefined;

async function copyEmail() {
  if (!contact.value) return;
  try {
    await navigator.clipboard.writeText(contact.value.email);
  } catch {
    return; // The mailto link stays; nothing new is announced.
  }
  status.value = "Copied";
  clearTimeout(timer);
  timer = setTimeout(() => (status.value = ""), COPIED_MS);
}
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <section class="db-page" aria-labelledby="contact-title">
    <div class="db-wrap">
      <div class="db-page__title">
        <DbBoard :rows="[{ text: 'Contact', id: 'contact-title', as: 'h1', size: 'title' }]" :enter="false" />
      </div>
      <template v-if="contact">
        <a :href="mailto" class="m-link db-contact__email">{{ contact.email }}</a>
        <div class="db-contact__actions">
          <button type="button" class="m-btn m-btn--primary" @click="copyEmail">Copy email</button>
          <NuxtLink to="/resume" class="m-btn m-btn--secondary">View résumé</NuxtLink>
          <span class="db-contact__status" aria-live="polite">{{ status }}</span>
        </div>
        <ul class="db-contact__links" role="list">
          <li>
            <a :href="`https://github.com/${contact.github}`" class="m-link" target="_blank" rel="noopener noreferrer">GitHub</a>
          </li>
          <li>
            <a :href="`https://linkedin.com/in/${contact.linkedin}`" class="m-link" target="_blank" rel="noopener noreferrer">LinkedIn</a>
          </li>
        </ul>
      </template>
    </div>
  </section>
</template>
