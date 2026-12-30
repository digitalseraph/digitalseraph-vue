<script setup lang="ts">
import PfWorkFolds from "./PfWorkFolds.vue";
import PfWorkRead from "./PfWorkRead.vue";
import PfWorkTabs from "./PfWorkTabs.vue";
import PfResult from "./PfResult.vue";
import { useDepth } from "../useDepth";

/** `kind` is how the projects stand at 3 minutes. In 30 seconds they are a list; with all the time, all are written out. */
const props = defineProps<{ kind: "folds" | "tabs" | "read" }>();
const { projects } = useContentIndex();
const depth = useDepth();
/** Written-out projects are long: the newest three of them. */
const shown = computed(() => (props.kind === "read" ? projects.value.slice(0, 3) : projects.value));
const parts = { folds: PfWorkFolds, tabs: PfWorkTabs, read: PfWorkRead };
</script>

<template>
  <ul v-if="depth === 0" class="pf-brief pf-swap" role="list">
    <li v-for="p in projects" :key="p.slug">
      <h3 class="pf-h3"><NuxtLink :to="`/work/${p.slug}`" class="m-link">{{ p.title }}</NuxtLink></h3>
      <PfResult :slug="p.slug" />
      <span class="pf-brief__year">{{ p.year }}</span>
    </li>
  </ul>
  <PfWorkRead v-else-if="depth === 2" class="pf-swap" :projects="projects" />
  <component :is="parts[props.kind]" v-else class="pf-swap" :projects="shown" />
  <NuxtLink v-if="depth === 1 && shown.length < projects.length" to="/work" class="m-link pf-more">All work</NuxtLink>
</template>

<style>
.pf-brief {
  margin: 0;
  padding: 0;
  border-bottom: 1px solid var(--pf-rule);
  list-style: none;
}
.pf-brief li {
  display: grid;
  grid-template-columns: minmax(0, 20rem) minmax(0, 1fr) auto;
  gap: 0.25rem 2rem;
  align-items: baseline;
  padding: 0.75rem 0;
  border-top: 1px solid var(--pf-rule);
}
.pf-brief .m-link {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
}
.pf-brief__year {
  color: var(--hw-muted);
  font-variant-numeric: tabular-nums;
}
@media (max-width: 767px) {
  .pf-brief li {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .pf-brief .pf-result {
    grid-row: 2;
    grid-column: 1 / -1;
    padding-bottom: 0.5rem;
  }
}
</style>
