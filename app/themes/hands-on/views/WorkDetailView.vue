<script setup lang="ts">
import HwArticle from "../components/HwArticle.vue";
import HwMark from "../components/HwMark.vue";
import HwRow from "../components/HwRow.vue";
import { useProjectSiblings } from "~/composables/useSiblings";
import { useHeadingAnchors } from "~/composables/useHeadingAnchors";
import { stemToSlug } from "~/utils/slug";
import type { WorkItem } from "#shared/types/content";

const props = defineProps<{ project: WorkItem }>();

const siblings = useProjectSiblings(() => props.project);
const articleRef = ref<HTMLElement | null>(null);
const { toast } = useHeadingAnchors(articleRef);

const facts = computed(() => [
  { label: "Year", value: String(props.project.year) },
  { label: "Role", value: props.project.role },
  { label: "Stack", value: props.project.stack.join(", ") },
]);

const LINK_LABELS = [
  ["live", "Live site"],
  ["repo", "Source"],
  ["writeup", "Write-up"],
] as const;
const links = computed(() =>
  LINK_LABELS.flatMap(([key, label]) => {
    const href = props.project.links?.[key];
    return href ? [{ href, label }] : [];
  }),
);
</script>

<template>
  <section class="hw-page">
    <div ref="articleRef" class="hw-wrap">
      <HwArticle :title="project.title" :facts="facts">
        <template #mark>
          <HwMark page="workDetail" :stack="project.stack" :slug="stemToSlug(project.stem)" />
        </template>
        <template #after-facts>
          <ul v-if="links.length" class="hw-article__links" role="list">
            <li v-for="l in links" :key="l.href">
              <a :href="l.href" class="m-link" target="_blank" rel="noopener noreferrer">{{ l.label }}</a>
            </li>
          </ul>
        </template>
        <template #body>
          <ContentBody :value="project" />
        </template>
      </HwArticle>

      <ul v-if="siblings.prev || siblings.next" class="hw-rows hw-article__nav" role="list" aria-label="More projects">
        <li v-if="siblings.prev">
          <HwRow :to="`/work/${siblings.prev.slug}`" :title="siblings.prev.title" :meta="['Previous project']" heading-level="h2" />
        </li>
        <li v-if="siblings.next">
          <HwRow :to="`/work/${siblings.next.slug}`" :title="siblings.next.title" :meta="['Next project']" heading-level="h2" />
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

<style>
.hw-shell .hw-article__links {
  display: flex;
  flex-wrap: wrap;
  gap: 0 1.5rem;
  margin: 0.5rem 0 0;
  padding: 0;
  list-style: none;
}
.hw-shell .hw-article__links a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-weight: 600;
}
</style>
