<script setup lang="ts">
import LtArticle from "../components/LtArticle.vue";
import LtRow from "../components/LtRow.vue";
import { useProjectSiblings } from "~/composables/useSiblings";
import { useHeadingAnchors } from "~/composables/useHeadingAnchors";
import type { WorkCollectionItem } from "@nuxt/content";

const props = defineProps<{ project: WorkCollectionItem }>();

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
  <section class="lt-page">
    <div ref="articleRef" class="lt-wrap">
      <LtArticle :title="project.title" :facts="facts">
        <template #after-facts>
          <ul v-if="links.length" class="lt-article__links" role="list">
            <li v-for="l in links" :key="l.href">
              <a :href="l.href" class="m-link" target="_blank" rel="noopener noreferrer">{{ l.label }}</a>
            </li>
          </ul>
        </template>
        <template #body>
          <ContentRenderer :value="project" />
        </template>
      </LtArticle>

      <ul v-if="siblings.prev || siblings.next" class="lt-rows lt-article__nav" role="list" aria-label="More projects">
        <li v-if="siblings.prev">
          <LtRow :to="`/work/${siblings.prev.slug}`" :title="siblings.prev.title" :meta="['Previous project']" heading-level="h2" />
        </li>
        <li v-if="siblings.next">
          <LtRow :to="`/work/${siblings.next.slug}`" :title="siblings.next.title" :meta="['Next project']" heading-level="h2" />
        </li>
      </ul>
    </div>

    <Transition name="lt-toast">
      <div v-if="toast" class="lt-toast" role="status" aria-live="polite">{{ toast }}</div>
    </Transition>
  </section>
</template>

<style>
:root[data-theme-name="living-type"] .lt-article__links {
  display: flex;
  flex-wrap: wrap;
  gap: 0 1.5rem;
  margin: 0.5rem 0 0;
  padding: 0;
  list-style: none;
}
:root[data-theme-name="living-type"] .lt-article__links a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: var(--lt-ink);
  font-weight: 600;
}
:root[data-theme-name="living-type"] .lt-article__nav {
  margin-top: clamp(3rem, 6vw, 5rem);
}
:root[data-theme-name="living-type"] .lt-toast {
  position: fixed;
  right: 1.5rem;
  bottom: 1.5rem;
  z-index: 40;
  padding: 0.625rem 1.25rem;
  border-radius: 999px;
  background: var(--lt-surface);
  border: 1px solid var(--accent);
  color: var(--lt-ink);
  font-weight: 600;
}
:root[data-theme-name="living-type"] .lt-toast-enter-active {
  transition: opacity var(--m-in) var(--ease);
}
:root[data-theme-name="living-type"] .lt-toast-leave-active {
  transition: opacity 300ms var(--ease);
}
:root[data-theme-name="living-type"] .lt-toast-enter-from,
:root[data-theme-name="living-type"] .lt-toast-leave-to {
  opacity: 0;
}
</style>
