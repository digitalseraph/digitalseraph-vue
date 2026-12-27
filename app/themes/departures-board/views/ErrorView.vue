<script setup lang="ts">
import { useErrorSuggestion } from "~/composables/useErrorSuggestion";
import DbBoard from "../components/DbBoard.vue";
// The error page renders outside app.vue, so the theme layout (and its CSS) is not mounted: import it here.
import "~/themes/shared/motion.css";
import "../tokens.css";
import "../fonts.css";
import "../chrome.css";

const props = defineProps<{ error: { statusCode: number; message?: string; url?: string } }>();

const { suggestion, onLinkClick } = useErrorSuggestion();

const isNotFound = computed(() => props.error.statusCode === 404);
// The status code is decoration; the message is the page's one h1.
const message = computed(() =>
  isNotFound.value ? "This page doesn't exist." : props.error.message || "Something went wrong.",
);
const statusRows = computed(() => [{ text: String(props.error.statusCode), as: "p" as const, size: "name" as const }]);
const messageRows = computed(() => [{ text: message.value, as: "h1" as const, size: "title" as const }]);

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
  <div class="db-shell">
    <a href="#main" class="db-skip">Skip to content</a>
    <header class="db-header">
      <div class="db-wrap db-header__bar">
        <NuxtLink to="/" class="db-wordmark" @click="onLinkClick($event, '/')">David Miller</NuxtLink>
      </div>
    </header>

    <main id="main" class="db-main">
      <div class="db-wrap db-error">
        <div class="db-error__status" aria-hidden="true">
          <DbBoard :rows="statusRows" :enter="false" />
        </div>
        <div class="db-page__title">
          <DbBoard :rows="messageRows" :enter="false" />
        </div>
        <p v-if="suggestion && isNotFound" class="db-error__suggest-line">
          <NuxtLink :to="suggestion.path" class="m-link db-error__suggest" @click="onLinkClick($event, suggestion.path)">
            Did you mean {{ suggestionLabel }}?
          </NuxtLink>
        </p>
        <ul class="db-error__links" role="list">
          <li v-for="l in LINKS" :key="l.to">
            <NuxtLink :to="l.to" class="m-btn m-btn--secondary" @click="onLinkClick($event, l.to)">{{ l.label }}</NuxtLink>
          </li>
        </ul>
      </div>
    </main>
  </div>
</template>
