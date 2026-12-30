<script setup lang="ts">
defineProps<{
  title: string;
  /** Rendered as a definition list. */
  facts: { label: string; value: string }[];
}>();
</script>

<template>
  <article class="hw-article">
    <div class="hw-top">
      <h1 class="hw-page__title">{{ title }}</h1>
      <slot name="mark" />
    </div>
    <dl class="hw-article__facts">
      <div v-for="f in facts" :key="f.label" class="hw-article__fact">
        <dt>{{ f.label }}</dt>
        <dd>{{ f.value }}</dd>
      </div>
    </dl>
    <slot name="after-facts" />
    <div class="prose hw-article__body">
      <slot name="body" />
    </div>
  </article>
</template>

<style>
.hw-shell .hw-article {
  min-width: 0;
}
.hw-shell .hw-article__facts {
  display: flex;
  flex-wrap: wrap;
  gap: 1.25rem 3rem;
  margin: clamp(1.5rem, 3vw, 2.5rem) 0 0;
  padding-block: 1.25rem;
  border-block: 1px solid var(--hw-line);
}
.hw-shell .hw-article__fact {
  min-width: 0;
}
.hw-shell .hw-article__fact dt {
  color: var(--hw-muted);
  font-size: var(--hw-step-0);
}
.hw-shell .hw-article__fact dd {
  margin: 0.125rem 0 0;
  color: var(--hw-ink);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.hw-shell .hw-article__body {
  max-width: 68ch;
  margin-top: clamp(2rem, 4vw, 3.5rem);
  font-size: var(--hw-step-1);
  line-height: 1.65;
  font-variant-numeric: normal;
}
/* No drop cap: the title is this theme's one large letterform. */
.hw-shell .hw-article__body p:first-of-type::first-letter {
  float: none;
  padding: 0;
  font-family: inherit;
  font-size: inherit;
  font-weight: inherit;
  line-height: inherit;
  color: inherit;
}
/* Heading permalinks read as headings, not links. */
.hw-shell .hw-article__body :where(h2, h3) a {
  color: var(--hw-ink);
  text-decoration: none;
}
.hw-shell .hw-article__body :where(h2, h3) {
  margin-top: 2.5em;
  color: var(--hw-ink);
  font-size: var(--hw-step-3);
  font-weight: 700;
  letter-spacing: -0.025em;
  line-height: 1.15;
}
</style>
