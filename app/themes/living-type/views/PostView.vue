<script setup lang="ts">
import LtArticle from "../components/LtArticle.vue";
import LtRow from "../components/LtRow.vue";
import { usePostSiblings } from "~/composables/useSiblings";
import { useHeadingAnchors } from "~/composables/useHeadingAnchors";
import { readingMinutes } from "~/utils/readingTime";
import { fmtPostDate } from "~/utils/postDate";
import type { WritingCollectionItem } from "@nuxt/content";

const props = defineProps<{ post: WritingCollectionItem }>();

const siblings = usePostSiblings(() => props.post);
// Scoped to the body so only article headings get permalinks.
const bodyRef = ref<HTMLElement | null>(null);
const { toast } = useHeadingAnchors(bodyRef);

const facts = computed(() => {
  const tags = props.post.tags ?? [];
  return [
    { label: "Published", value: fmtPostDate(props.post.date) },
    { label: "Reading time", value: `${readingMinutes(props.post.body ? JSON.stringify(props.post.body) : "")} min` },
    ...(tags.length ? [{ label: "Tags", value: tags.join(", ") }] : []),
  ];
});
</script>

<template>
  <section class="lt-page">
    <div class="lt-wrap">
      <LtArticle :title="post.title" :facts="facts">
        <template #body>
          <div ref="bodyRef">
            <ContentRenderer :value="post" />
          </div>
        </template>
      </LtArticle>

      <ul v-if="siblings.prev || siblings.next" class="lt-rows lt-article__nav" role="list" aria-label="More posts">
        <li v-if="siblings.prev">
          <LtRow :to="`/writing/${siblings.prev.slug}`" :title="siblings.prev.title" :meta="['Previous post']" heading-level="h2" />
        </li>
        <li v-if="siblings.next">
          <LtRow :to="`/writing/${siblings.next.slug}`" :title="siblings.next.title" :meta="['Next post']" heading-level="h2" />
        </li>
      </ul>
    </div>

    <Transition name="lt-toast">
      <div v-if="toast" class="lt-toast" role="status" aria-live="polite">{{ toast }}</div>
    </Transition>
  </section>
</template>
