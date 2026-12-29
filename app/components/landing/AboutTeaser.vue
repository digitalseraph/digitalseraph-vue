<script setup lang="ts">
import { computed } from "vue";
import SectionReveal from "~/components/primitives/SectionReveal.vue";
import SectionKicker from "~/components/primitives/SectionKicker.vue";

const summary = await useAboutSummary();
const profile = useProfile();
const text = computed(() =>
  [summary.value, profile.value?.company && `Currently at ${profile.value.company}.`].filter(Boolean).join(" "),
);
</script>

<template>
  <SectionReveal class="max-w-[1280px] mx-auto px-6 md:px-8 py-20">
    <SectionKicker command="cat about.md" class="mb-6" />
    <p v-if="text" class="text-body-l text-[var(--text)] max-w-2xl leading-relaxed">
      {{ text }}
    </p>
    <div class="mt-8">
      <NuxtLink to="/about" class="inline-flex items-center min-h-[44px] font-mono text-mono-l text-[var(--accent)] hover:underline underline-offset-4">
        read more →
      </NuxtLink>
    </div>
  </SectionReveal>
</template>
