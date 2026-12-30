<script setup lang="ts">
import { useErrorSuggestion } from "~/composables/useErrorSuggestion";
// The error page renders outside app.vue, so the theme's layout (and its CSS) is not mounted. The theme's own
// ErrorView imports its tokens and fills the slot with something to play with.
import "~/themes/shared/motion.css";
import "../base.css";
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
  <div class="hw-shell">
    <a href="#main" class="hw-skip">Skip to content</a>
    <header class="hw-header">
      <div class="hw-wrap hw-header__bar">
        <NuxtLink to="/" class="hw-wordmark" @click="onLinkClick($event, '/')">David Miller</NuxtLink>
      </div>
    </header>

    <main id="main" class="hw-main">
      <div class="hw-wrap hw-error">
        <p class="hw-error__status" aria-hidden="true">{{ error.statusCode }}</p>
        <h1 class="hw-error__message">{{ message }}</h1>
        <p v-if="suggestion && isNotFound" class="hw-error__suggest-line">
          <NuxtLink :to="suggestion.path" class="m-link hw-error__suggest" @click="onLinkClick($event, suggestion.path)">
            Did you mean {{ suggestionLabel }}?
          </NuxtLink>
        </p>
        <ul class="hw-error__links" role="list">
          <li v-for="l in LINKS" :key="l.to">
            <NuxtLink :to="l.to" class="m-btn m-btn--secondary" @click="onLinkClick($event, l.to)">{{ l.label }}</NuxtLink>
          </li>
        </ul>
        <div v-if="$slots.default" class="hw-error__play">
          <slot />
        </div>
      </div>
    </main>
  </div>
</template>

<style>
.hw-shell .hw-error {
  padding-block: clamp(2.5rem, 6vw, 5rem);
}
.hw-shell .hw-error__status {
  margin: 0;
  color: var(--accent);
  font-size: clamp(5rem, 16vw, 11rem);
  font-weight: var(--hw-title-weight);
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.045em;
  line-height: 0.9;
}
.hw-shell .hw-error__message {
  max-width: 24ch;
  margin: clamp(1.5rem, 3vw, 2.5rem) 0 0;
  color: var(--hw-ink);
  font-size: var(--hw-step-5);
  font-weight: var(--hw-title-weight);
  letter-spacing: -0.035em;
  line-height: 1;
  text-wrap: balance;
}
.hw-shell .hw-error__suggest-line {
  margin: 1.25rem 0 0;
}
.hw-shell .hw-error__suggest {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-size: var(--hw-step-1);
  font-weight: 600;
}
.hw-shell .hw-error__links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin: 1.5rem 0 0;
  padding: 0;
  list-style: none;
}
.hw-shell .hw-error__play {
  margin-top: clamp(2rem, 4vw, 3rem);
}
</style>
