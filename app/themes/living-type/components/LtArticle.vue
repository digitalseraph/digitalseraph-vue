<script setup lang="ts">
defineProps<{
  title: string;
  /** Rendered as a definition list. */
  facts: { label: string; value: string }[];
}>();
</script>

<template>
  <article class="lt-article">
    <h1 class="lt-article__title">{{ title }}</h1>
    <dl class="lt-article__facts">
      <div v-for="f in facts" :key="f.label" class="lt-article__fact">
        <dt>{{ f.label }}</dt>
        <dd>{{ f.value }}</dd>
      </div>
    </dl>
    <slot name="after-facts" />
    <div class="prose lt-article__body">
      <slot name="body" />
    </div>
  </article>
</template>

<style>
:root[data-theme-name="living-type"] .lt-article {
  min-width: 0;
}
:root[data-theme-name="living-type"] .lt-article__title {
  max-width: 18ch;
  margin: 0;
  color: var(--lt-ink);
  font-size: var(--lt-step-5);
  font-weight: 800;
  font-variation-settings: "opsz" 96;
  letter-spacing: -0.035em;
  line-height: 1;
  text-wrap: balance;
}
:root[data-theme-name="living-type"] .lt-article__facts {
  display: flex;
  flex-wrap: wrap;
  gap: 1.25rem 3rem;
  margin: clamp(1.5rem, 3vw, 2.5rem) 0 0;
  padding-block: 1.25rem;
  border-block: 1px solid var(--lt-line);
}
:root[data-theme-name="living-type"] .lt-article__fact {
  min-width: 0;
}
:root[data-theme-name="living-type"] .lt-article__fact dt {
  color: var(--lt-muted);
  font-size: var(--lt-step-0);
}
:root[data-theme-name="living-type"] .lt-article__fact dd {
  margin: 0.125rem 0 0;
  color: var(--lt-ink);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
:root[data-theme-name="living-type"] .lt-article__body {
  max-width: 68ch;
  margin-top: clamp(2rem, 4vw, 3.5rem);
  font-size: var(--lt-step-1);
  line-height: 1.65;
  font-variant-numeric: normal;
}
/* No drop cap: the title is this theme's one large letterform. */
:root[data-theme-name="living-type"] .lt-article__body p:first-of-type::first-letter {
  float: none;
  padding: 0;
  font-family: inherit;
  font-size: inherit;
  font-weight: inherit;
  line-height: inherit;
  color: inherit;
}
/* Heading permalinks read as headings, not links. */
:root[data-theme-name="living-type"] .lt-article__body :where(h2, h3) a {
  color: var(--lt-ink);
  text-decoration: none;
}
:root[data-theme-name="living-type"] .lt-article__body :where(h2, h3) {
  margin-top: 2.5em;
  color: var(--lt-ink);
  font-size: var(--lt-step-3);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.15;
}
</style>
