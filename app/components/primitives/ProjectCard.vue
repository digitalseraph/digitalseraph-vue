<script setup lang="ts">
import { computed, ref } from "vue";
import TagChip from "./TagChip.vue";
import { useCardTilt } from "~/composables/useCardTilt";

const props = defineProps<{
  slug: string;
  title: string;
  year: number;
  role: string;
  summary: string;
  stack: string[];
  cover?: string;
  headingLevel?: "h2" | "h3";
}>();

const tag = props.headingLevel ?? "h3";

// The drawings in /og only repeat the title; they are for link previews. A real picture is shown.
const picture = computed(() => (props.cover?.startsWith("/og/") ? undefined : props.cover));
const SHOWN_TAGS = 6;
// One more tag takes no more room than "+1 more".
const shownTags = computed(() => (props.stack.length <= SHOWN_TAGS + 1 ? props.stack : props.stack.slice(0, SHOWN_TAGS)));
const hiddenTags = computed(() => props.stack.length - shownTags.value.length);

const cardRef = ref<HTMLElement | null>(null);
useCardTilt(cardRef);
</script>

<template>
  <div ref="cardRef" class="card-tilt">
    <NuxtLink
      :to="`/work/${slug}`"
      class="group flex flex-col h-full rounded-md border border-[var(--line)] bg-[var(--canvas-raised)] p-6 transition-colors hover:border-[var(--accent)]"
    >
      <!-- The title first, for whoever hears the card read out; the eye meets the picture and the role before it. -->
      <component :is="tag" class="mb-3 text-display-m font-display font-semibold tracking-[-0.02em] text-[var(--text)] group-hover:text-[var(--accent)] transition-colors">{{ title }}</component>
      <img v-if="picture" :src="picture" alt="" loading="lazy" class="-order-2 mb-5 w-full aspect-[16/9] object-cover rounded-sm" >
      <p class="-order-1 flex justify-between gap-4 mb-3 font-mono text-mono text-[var(--text-muted)]">
        <span>{{ role }}</span><span>{{ year }}</span>
      </p>
      <p class="mb-6 text-[var(--text-muted)]">{{ summary }}</p>
      <div class="mt-auto flex flex-wrap items-center gap-1.5">
        <TagChip v-for="s in shownTags" :key="s">{{ s }}</TagChip>
        <span v-if="hiddenTags" class="pl-1 font-mono text-xs text-[var(--text-muted)]">+{{ hiddenTags }} more<span class="sr-only"> technologies</span></span>
      </div>
    </NuxtLink>
  </div>
</template>

<style scoped>
.card-tilt {
  height: 100%;
  transition: transform 180ms cubic-bezier(0.2, 0.6, 0.2, 1);
  transform-style: preserve-3d;
  will-change: transform;
}
</style>
