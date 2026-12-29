<script setup lang="ts">
import { ref, computed } from "vue";
import WorkMetaHeader from "~/components/work/WorkMetaHeader.vue";
import WorkNav from "~/components/work/WorkNav.vue";
import WorkToc from "~/components/work/WorkToc.vue";
import { useProjectSiblings } from "~/composables/useSiblings";
import { useHeadingAnchors } from "~/composables/useHeadingAnchors";
import { extractHeadings } from "~/utils/extractHeadings";
import type { WorkItem } from "#shared/types/content";

const props = defineProps<{ project: WorkItem }>();

const siblings = useProjectSiblings(() => props.project);

const headings = computed(() => extractHeadings(props.project.body));

const articleRef = ref<HTMLElement | null>(null);
const { toast } = useHeadingAnchors(articleRef);
</script>

<template>
  <section class="max-w-[1280px] mx-auto px-6 md:px-8 py-24">
    <div class="lg:grid lg:grid-cols-[minmax(0,65ch)_240px] lg:gap-12">
      <article ref="articleRef" class="min-w-0">
        <h1 class="text-display-l font-display font-semibold tracking-[-0.03em] mb-6">{{ project.title }}</h1>
        <WorkMetaHeader :year="project.year" :role="project.role" :stack="project.stack" />
        <div class="prose prose-invert max-w-none mt-8">
          <ContentBody :value="project" />
        </div>
        <WorkNav class="mt-16" :prev="siblings.prev" :next="siblings.next" />
      </article>

      <div class="hidden lg:block">
        <div class="sticky top-20">
          <WorkToc :headings="headings" />
        </div>
      </div>
    </div>
  </section>

  <!-- There from the start: a screen reader only announces a status that it knew before. -->
  <div role="status">
    <Transition
      enter-active-class="transition-opacity duration-150"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition-opacity duration-300"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="toast"
        class="fixed bottom-6 right-6 z-40 font-mono text-mono bg-[var(--canvas-raised)] border border-[var(--accent)] text-[var(--accent)] px-3 py-2 rounded-md"
      >{{ toast }}</div>
    </Transition>
  </div>
</template>
