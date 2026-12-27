<script setup lang="ts">
import DbBoard from "./DbBoard.vue";

defineProps<{
  title: string;
  /** Rendered as a definition list. */
  facts: { label: string; value: string }[];
}>();
</script>

<template>
  <article class="db-article">
    <div class="db-page__title">
      <DbBoard :rows="[{ text: title, as: 'h1', size: 'title' }]" :enter="false" />
    </div>
    <dl class="db-article__facts">
      <div v-for="f in facts" :key="f.label" class="db-article__fact">
        <dt>{{ f.label }}</dt>
        <dd>{{ f.value }}</dd>
      </div>
    </dl>
    <slot name="after-facts" />
    <div class="prose db-article__body">
      <slot name="body" />
    </div>
  </article>
</template>
