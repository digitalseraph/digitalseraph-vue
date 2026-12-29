<script setup lang="ts">
import { useRoute } from "vue-router";
import { useErrorSuggestion } from "~/composables/useErrorSuggestion";

defineProps<{ error: { statusCode: number; message?: string; url?: string } }>();

const path = useRoute().fullPath;
const { suggestion, onLinkClick } = useErrorSuggestion();

function go(to: string) {
  clearError({ redirect: to });
}
</script>

<template>
  <main class="min-h-screen flex items-center justify-center px-8 py-24 bg-[var(--canvas)]">
    <div class="max-w-2xl w-full">
      <div class="font-mono text-mono text-[var(--text-dim)] mb-4 tracking-[0.2em] uppercase">
        ~/digitalseraph.com · error
      </div>

      <div class="font-mono text-mono-l space-y-2 mb-8">
        <div>
          <span class="text-[var(--accent)]">$</span>
          <span class="ml-2 text-[var(--text)]">cat {{ path }}</span>
        </div>
        <div v-if="error.statusCode === 404" class="text-[var(--text-muted)]">
          bash: {{ path }}: No such file or directory
        </div>
        <div v-else class="text-[var(--text-muted)]">
          bash: {{ error.statusCode }}: {{ error.message || 'internal error' }}
        </div>
      </div>

      <div v-if="suggestion && error.statusCode === 404" class="font-mono text-mono-l mb-8">
        <div class="text-[var(--text-dim)]">did you mean:</div>
        <NuxtLink
          :to="suggestion.path"
          class="block mt-1 text-[var(--accent)] hover:underline underline-offset-4"
          @click="onLinkClick($event, suggestion.path)"
        >→ {{ suggestion.path }}<span v-if="suggestion.label && suggestion.label !== suggestion.path" class="ml-2 text-[var(--text-dim)]">{{ suggestion.label }}</span></NuxtLink>
      </div>

      <h1 class="text-display-l font-display font-semibold tracking-[-0.03em] mb-6 text-[var(--text)]">
        <span v-if="error.statusCode === 404">page not found</span>
        <span v-else>something broke</span>
      </h1>

      <p class="text-[var(--text-muted)] mb-10">
        <span v-if="error.statusCode === 404">
          The path you followed doesn't exist. It may have moved, been renamed, or never existed.
        </span>
        <span v-else>
          An unexpected error occurred. Try reloading, or head back home.
        </span>
      </p>

      <div class="flex flex-wrap gap-x-6 font-mono text-mono">
        <button
          type="button"
          class="inline-flex items-center min-h-[44px] text-[var(--accent)] hover:underline underline-offset-4"
          @click="go('/')"
        >→ cd ~</button>
        <NuxtLink to="/resume" class="inline-flex items-center min-h-[44px] text-[var(--accent)] hover:underline underline-offset-4" @click="onLinkClick($event, '/resume')">→ launch résumé terminal</NuxtLink>
        <NuxtLink to="/work" class="inline-flex items-center min-h-[44px] text-[var(--accent)] hover:underline underline-offset-4" @click="onLinkClick($event, '/work')">→ selected work</NuxtLink>
      </div>
    </div>
  </main>
</template>
