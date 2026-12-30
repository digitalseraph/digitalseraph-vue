<script setup lang="ts">
import HwArticle from "../components/HwArticle.vue";
import HwMark from "../components/HwMark.vue";
import HwRow from "../components/HwRow.vue";
import { usePostSiblings } from "~/composables/useSiblings";
import { useHeadingAnchors } from "~/composables/useHeadingAnchors";
import { readingMinutes } from "~/utils/readingTime";
import { fmtPostDate } from "~/utils/postDate";
import type { PostItem } from "#shared/types/content";

const props = defineProps<{ post: PostItem }>();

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
  <section class="hw-page">
    <div class="hw-wrap">
      <HwArticle :title="post.title" :facts="facts">
        <template #mark>
          <HwMark page="post" />
        </template>
        <template #body>
          <div ref="bodyRef">
            <ContentBody :value="post" />
          </div>
        </template>
      </HwArticle>

      <ul v-if="siblings.prev || siblings.next" class="hw-rows hw-article__nav" role="list" aria-label="More posts">
        <li v-if="siblings.prev">
          <HwRow :to="`/writing/${siblings.prev.slug}`" :title="siblings.prev.title" :meta="['Previous post']" heading-level="h2" />
        </li>
        <li v-if="siblings.next">
          <HwRow :to="`/writing/${siblings.next.slug}`" :title="siblings.next.title" :meta="['Next post']" heading-level="h2" />
        </li>
      </ul>
    </div>

    <div role="status">
      <Transition name="hw-toast">
        <div v-if="toast" class="hw-toast">{{ toast }}</div>
      </Transition>
    </div>
  </section>
</template>
