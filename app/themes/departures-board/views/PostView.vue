<script setup lang="ts">
import DbArticle from "../components/DbArticle.vue";
import DbRow from "../components/DbRow.vue";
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
  <section class="db-page">
    <div class="db-wrap">
      <DbArticle :title="post.title" :facts="facts">
        <template #body>
          <div ref="bodyRef">
            <ContentRenderer :value="post" />
          </div>
        </template>
      </DbArticle>

      <ul v-if="siblings.prev || siblings.next" class="db-rows db-article__nav" role="list" aria-label="More posts">
        <li v-if="siblings.prev">
          <DbRow
            :to="`/writing/${siblings.prev.slug}`"
            :title="siblings.prev.title"
            :cells="[{ label: 'Go to', value: 'Previous post' }]"
            heading-level="h2"
          />
        </li>
        <li v-if="siblings.next">
          <DbRow
            :to="`/writing/${siblings.next.slug}`"
            :title="siblings.next.title"
            :cells="[{ label: 'Go to', value: 'Next post' }]"
            heading-level="h2"
          />
        </li>
      </ul>
    </div>

    <Transition name="db-toast">
      <div v-if="toast" class="db-toast" role="status" aria-live="polite">{{ toast }}</div>
    </Transition>
  </section>
</template>
