<script setup lang="ts">
const DONE_MS = 2000;
const resume = useResume();
const email = computed(() => resume.value?.contact.email);
const news = ref("");
let timer: ReturnType<typeof setTimeout> | undefined;

/** Copies the address. Where the browser refuses, the mail program opens instead. */
async function copy(): Promise<void> {
  if (!email.value) return;
  try {
    await navigator.clipboard.writeText(email.value);
  } catch {
    window.location.href = `mailto:${email.value}`;
    return;
  }
  news.value = "Copied";
  clearTimeout(timer);
  timer = setTimeout(() => (news.value = ""), DONE_MS);
}
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <button v-if="email" type="button" class="m-btn m-btn--primary pf-email" :class="{ 'is-done': news }" :aria-label="`Copy the email address ${email}`" @click="copy">
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <g class="pf-email__sheet"><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></g>
      <path class="pf-email__tick" d="M5 13l5 5 9-11" pathLength="1" />
    </svg>
    <span>{{ email }}</span>
  </button>
  <span class="sr-only" role="status">{{ news }}</span>
</template>

<style>
.pf-email {
  gap: 0.6rem;
}
.pf-email > span {
  min-width: 0;
  overflow-wrap: anywhere;
}
.pf-email svg {
  flex: none;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.pf-email__sheet {
  transition: opacity var(--m-out) var(--ease);
}
.pf-email__tick {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  opacity: 0;
  transition: stroke-dashoffset var(--pf-mid) var(--ease), opacity var(--m-press) var(--ease);
}
.pf-email.is-done .pf-email__sheet {
  opacity: 0;
}
.pf-email.is-done .pf-email__tick {
  stroke-dashoffset: 0;
  opacity: 1;
}
</style>
