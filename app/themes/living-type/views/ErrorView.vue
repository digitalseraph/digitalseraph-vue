<script setup lang="ts">
import { useErrorSuggestion } from "~/composables/useErrorSuggestion";
// The error page renders outside app.vue, so the theme layout (and its CSS) is not mounted: import it here.
import "~/themes/shared/motion.css";
import "../tokens.css";
import "../fonts.css";
import "../chrome.css";

const props = defineProps<{ error: { statusCode: number; message?: string; url?: string } }>();

const { suggestion, onLinkClick } = useErrorSuggestion();

const isNotFound = computed(() => props.error.statusCode === 404);
// The numeral is decoration; the message is the page's one h1.
const message = computed(() =>
  isNotFound.value ? "This page doesn't exist." : props.error.message || "Something went wrong.",
);

// Base labels are lowercase ("home"); the sentence wants a capital.
const suggestionLabel = computed(() => {
  const label = suggestion.value?.label || suggestion.value?.path || "";
  return label.charAt(0).toUpperCase() + label.slice(1);
});

const LINKS = [
  { to: "/", label: "Home" },
  { to: "/work", label: "Work" },
  { to: "/writing", label: "Writing" },
] as const;
</script>

<template>
  <div class="lt-shell">
    <a href="#main" class="lt-skip">Skip to content</a>
    <header class="lt-header">
      <div class="lt-wrap lt-header__bar">
        <NuxtLink to="/" class="lt-wordmark" @click="onLinkClick($event, '/')">David Miller</NuxtLink>
      </div>
    </header>

    <main id="main" class="lt-main">
      <div class="lt-wrap lt-error">
        <p class="lt-error__status" aria-hidden="true">{{ error.statusCode }}</p>
        <h1 class="lt-error__message">{{ message }}</h1>
        <p v-if="suggestion && isNotFound" class="lt-error__suggest-line">
          <NuxtLink :to="suggestion.path" class="m-link lt-error__suggest" @click="onLinkClick($event, suggestion.path)">
            Did you mean {{ suggestionLabel }}?
          </NuxtLink>
        </p>
        <ul class="lt-error__links" role="list">
          <li v-for="l in LINKS" :key="l.to">
            <NuxtLink :to="l.to" class="m-btn m-btn--secondary" @click="onLinkClick($event, l.to)">{{ l.label }}</NuxtLink>
          </li>
        </ul>
      </div>
    </main>
  </div>
</template>

<style>
:root[data-theme-name="living-type"] .lt-error {
  padding-block: clamp(2.5rem, 6vw, 5rem);
}
:root[data-theme-name="living-type"] .lt-error__status {
  margin: 0;
  color: var(--accent);
  font-size: var(--lt-name);
  font-weight: 800;
  font-variation-settings: "opsz" 96;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.045em;
  line-height: 0.9;
}
:root[data-theme-name="living-type"] .lt-error__message {
  max-width: 24ch;
  margin: clamp(1.5rem, 3vw, 2.5rem) 0 0;
  color: var(--lt-ink);
  font-size: var(--lt-step-5);
  font-weight: 800;
  font-variation-settings: "opsz" 96;
  letter-spacing: -0.035em;
  line-height: 1;
  text-wrap: balance;
}
:root[data-theme-name="living-type"] .lt-error__suggest-line {
  margin: 1.25rem 0 0;
}
:root[data-theme-name="living-type"] .lt-error__suggest {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-size: var(--lt-step-1);
  font-weight: 600;
}
:root[data-theme-name="living-type"] .lt-error__links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin: 1.5rem 0 0;
  padding: 0;
  list-style: none;
}
</style>
