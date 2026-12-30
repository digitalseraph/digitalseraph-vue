<script setup lang="ts">
import HwRow from "./HwRow.vue";
import { useFeaturedWork, useRecentPosts } from "~/composables/useHomeContent";
import { fmtPostDate } from "~/utils/postDate";
import { stemToSlug } from "~/utils/slug";

/** What follows the first screen of every hands-on home page. */
const resume = useResume();
const contact = computed(() => resume.value?.contact);
const [projects, posts] = await Promise.all([useFeaturedWork(), useRecentPosts(3)]);
</script>

<template>
  <div>
    <section id="work" class="hw-section" aria-labelledby="work-title">
      <div class="hw-wrap">
        <div class="hw-section__head">
          <h2 id="work-title" class="hw-section__title">Selected work</h2>
          <NuxtLink to="/work" class="m-link hw-section__more">All work</NuxtLink>
        </div>
        <ul class="hw-rows" role="list">
          <li v-for="p in projects" :key="p.id">
            <HwRow :to="`/work/${stemToSlug(p.stem)}`" :title="p.title" :text="p.summary" :meta="[String(p.year), p.role]" heading-level="h3" />
          </li>
        </ul>
      </div>
    </section>

    <section v-if="posts.length" id="writing" class="hw-section" aria-labelledby="writing-title">
      <div class="hw-wrap">
        <div class="hw-section__head">
          <h2 id="writing-title" class="hw-section__title">Writing</h2>
          <NuxtLink to="/writing" class="m-link hw-section__more">All writing</NuxtLink>
        </div>
        <ul class="hw-rows" role="list">
          <li v-for="p in posts" :key="p.id">
            <HwRow :to="`/writing/${stemToSlug(p.stem)}`" :title="p.title" :text="p.excerpt" :meta="[fmtPostDate(p.date)]" heading-level="h3" />
          </li>
        </ul>
      </div>
    </section>

    <section v-if="contact" id="contact" class="hw-section" aria-labelledby="contact-title">
      <div class="hw-wrap hw-close">
        <h2 id="contact-title" class="hw-section__title">Get in touch</h2>
        <a :href="`mailto:${contact.email}`" class="m-btn m-btn--primary">Email me</a>
        <NuxtLink to="/resume" class="m-btn m-btn--secondary">View résumé</NuxtLink>
      </div>
    </section>
  </div>
</template>

<style>
.hw-shell .hw-section {
  padding-top: clamp(4rem, 8vw, 7rem);
}
.hw-shell .hw-section__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 2rem;
  margin-bottom: clamp(1.25rem, 2.5vw, 2rem);
}
.hw-shell .hw-section__title {
  margin: 0;
  color: var(--hw-ink);
  font-size: var(--hw-step-5);
  font-weight: var(--hw-title-weight);
  letter-spacing: -0.045em;
  line-height: 1;
}
.hw-shell .hw-section__more {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-weight: 600;
}
.hw-shell .hw-close {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}
.hw-shell .hw-close .hw-section__title {
  flex: 1 1 auto;
}
</style>
