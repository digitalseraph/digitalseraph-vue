<script setup lang="ts">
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
  <section class="lt-page" aria-labelledby="contact-title">
    <div class="lt-wrap">
      <h1 id="contact-title" class="lt-page__title">Contact</h1>
      <template v-if="contact">
        <a :href="mailto" class="m-link lt-contact__email">{{ contact.email }}</a>
        <div class="lt-contact__actions">
          <button type="button" class="m-btn m-btn--primary" @click="copyEmail">Copy email</button>
          <NuxtLink to="/resume" class="m-btn m-btn--secondary">View résumé</NuxtLink>
          <span class="lt-contact__status" aria-live="polite">{{ status }}</span>
        </div>
        <ul class="lt-contact__links" role="list">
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

<style>
:root[data-theme-name="living-type"] .lt-contact__email {
  display: inline-block;
  max-width: 100%;
  color: var(--lt-ink);
  font-size: clamp(1.375rem, 6.4vw, 5.25rem);
  font-weight: 800;
  font-variation-settings: "opsz" 96;
  letter-spacing: -0.04em;
  line-height: 1.1;
  overflow-wrap: anywhere;
  background-size: 0 3px;
}
:root[data-theme-name="living-type"] .lt-contact__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  margin-top: clamp(1.5rem, 3vw, 2.5rem);
}
:root[data-theme-name="living-type"] .lt-contact__status {
  min-width: 5rem;
  color: var(--accent);
  font-weight: 600;
}
:root[data-theme-name="living-type"] .lt-contact__links {
  display: flex;
  gap: 0.5rem;
  margin: 1.5rem 0 0 -0.75rem;
  padding: 0;
  list-style: none;
}
:root[data-theme-name="living-type"] .lt-contact__links a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding-inline: 0.75rem;
  font-weight: 600;
}

@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  :root[data-theme-name="living-type"] .lt-contact__email:hover {
    background-size: 100% 3px;
  }
}

@media (max-width: 767px) {
  :root[data-theme-name="living-type"] .lt-contact__actions .m-btn {
    flex: 1 1 100%;
  }
}
</style>
