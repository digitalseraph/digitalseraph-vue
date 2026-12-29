<script setup lang="ts">
import { ref, computed } from "vue";
import PostMetaHeader from "~/components/writing/PostMetaHeader.vue";
import PostMetaTags from "~/components/writing/PostMetaTags.vue";
import PostNav from "~/components/writing/PostNav.vue";
import ReadingProgress from "~/components/writing/ReadingProgress.vue";
import WorkToc from "~/components/work/WorkToc.vue";
import { readingMinutes } from "~/utils/readingTime";
import { extractHeadings } from "~/utils/extractHeadings";
import { useHeadingAnchors } from "~/composables/useHeadingAnchors";
import { usePostSiblings } from "~/composables/useSiblings";
import type { PostItem } from "#shared/types/content";

const props = defineProps<{ post: PostItem }>();

const siblings = usePostSiblings(() => props.post);

const reading = computed(() => {
  const bodyText = props.post.body ? JSON.stringify(props.post.body) : "";
  return readingMinutes(bodyText);
});

const headings = computed(() => extractHeadings(props.post.body));

const articleRef = ref<HTMLElement | null>(null);
const { toast } = useHeadingAnchors(articleRef);
</script>

<template>
  <ReadingProgress />
  <section class="max-w-[1280px] mx-auto px-6 md:px-8 py-24">
    <div class="lg:grid lg:grid-cols-[minmax(0,65ch)_240px] lg:gap-12">
      <article ref="articleRef" class="min-w-0">
        <PostMetaHeader :date="post.date" :reading-minutes="reading" />
        <h1 class="text-display-l font-display font-semibold tracking-[-0.03em] mb-4 mt-2">
          {{ post.title }}
        </h1>
        <PostMetaTags :tags="post.tags ?? []" class="mb-10" />
        <div class="prose prose-invert max-w-none">
          <ContentBody :value="post" />
        </div>
        <PostNav class="mt-16" :prev="siblings.prev" :next="siblings.next" />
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
