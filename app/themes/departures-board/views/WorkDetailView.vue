<script setup lang="ts">
import DbArticle from "../components/DbArticle.vue";
import DbRow from "../components/DbRow.vue";
import { useProjectSiblings } from "~/composables/useSiblings";
import { useHeadingAnchors } from "~/composables/useHeadingAnchors";
import type { WorkCollectionItem } from "@nuxt/content";

const props = defineProps<{ project: WorkCollectionItem }>();

const siblings = useProjectSiblings(() => props.project);
const bodyRef = ref<HTMLElement | null>(null);
const { toast } = useHeadingAnchors(bodyRef);

const facts = computed(() => [
  { label: "Year", value: String(props.project.year) },
  { label: "Role", value: props.project.role },
  { label: "Stack", value: props.project.stack.join(", ") },
]);

// A site path, not a protocol-relative "//host" URL.
const INTERNAL_PATH = /^\/(?!\/)/;
const LINK_LABELS = [
  ["live", "Live site"],
  ["repo", "Source"],
  ["writeup", "Write-up"],
] as const;
const links = computed(() =>
  LINK_LABELS.flatMap(([key, label]) => {
    const href = props.project.links?.[key];
    return href ? [{ href, label, internal: INTERNAL_PATH.test(href) }] : [];
  }),
);
</script>

<template>
  <section class="db-page">
    <div class="db-wrap">
      <DbArticle :title="project.title" :facts="facts">
        <template #after-facts>
          <ul v-if="links.length" class="db-article__links" role="list">
            <li v-for="l in links" :key="l.href">
              <NuxtLink v-if="l.internal" :to="l.href" class="m-link">{{ l.label }}</NuxtLink>
              <a v-else :href="l.href" class="m-link" target="_blank" rel="noopener noreferrer">{{ l.label }}</a>
            </li>
          </ul>
        </template>
        <template #body>
          <div ref="bodyRef">
            <ContentRenderer :value="project" />
          </div>
        </template>
      </DbArticle>

      <ul v-if="siblings.prev || siblings.next" class="db-rows db-article__nav" role="list" aria-label="More projects">
        <li v-if="siblings.prev">
          <DbRow
            :to="`/work/${siblings.prev.slug}`"
            :title="siblings.prev.title"
            :cells="[{ label: 'Go to', value: 'Previous project' }]"
            heading-level="h2"
          />
        </li>
        <li v-if="siblings.next">
          <DbRow
            :to="`/work/${siblings.next.slug}`"
            :title="siblings.next.title"
            :cells="[{ label: 'Go to', value: 'Next project' }]"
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
