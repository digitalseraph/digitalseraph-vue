<script setup lang="ts">
import LtHeroName from "../components/LtHeroName.vue";
import LtRow from "../components/LtRow.vue";
import LtStackSpecimen from "../components/LtStackSpecimen.vue";
import { useFeaturedWork, useRecentPosts } from "~/composables/useHomeContent";
import { fmtPostDate } from "~/utils/postDate";
import { stemToSlug } from "~/utils/slug";

const { enter } = useEntrance("living-type");
const resume = useResume();
const { data: about } = await useAsyncData("about-summary", () => queryCollection("about").select("summary").first());
const projects = await useFeaturedWork();
const posts = await useRecentPosts(3);

const header = computed(() => resume.value?.header);
const contact = computed(() => resume.value?.contact);
const skills = computed(() => resume.value?.skills ?? []);
const mailto = computed(() => (header.value ? `mailto:${header.value.email}` : undefined));
</script>

<template>
  <div class="lt-home">
    <section class="lt-hero" aria-label="Introduction" :data-enter="enter || undefined">
      <div class="lt-wrap lt-hero__inner">
        <LtHeroName v-if="header" :name="header.name" />
        <div class="m-rule lt-hero__rule" style="--d: 300" />
        <div class="lt-hero__under">
          <p v-if="about?.summary" class="m-up lt-hero__lead" style="--d: 430">{{ about.summary }}</p>
          <div class="lt-hero__actions">
            <NuxtLink to="/resume" class="m-btn m-btn--primary m-up" style="--d: 490">View résumé</NuxtLink>
            <a v-if="mailto" :href="mailto" class="m-btn m-btn--secondary m-up" style="--d: 550">Email me</a>
          </div>
        </div>
      </div>
    </section>

    <section id="work" class="lt-section" aria-labelledby="work-title">
      <div class="lt-wrap">
        <div class="lt-section__head">
          <h2 id="work-title" class="lt-section__title">Selected work</h2>
          <NuxtLink to="/work" class="m-link lt-section__more">All work</NuxtLink>
        </div>
        <ul class="lt-rows" role="list">
          <li v-for="p in projects" :key="p.id">
            <LtRow :to="`/work/${stemToSlug(p.stem)}`" :title="p.title" :meta="[String(p.year), p.role]" heading-level="h3" />
          </li>
        </ul>
      </div>
    </section>

    <LtStackSpecimen v-if="skills.length" :groups="skills" />

    <section v-if="posts.length" id="writing" class="lt-section" aria-labelledby="writing-title">
      <div class="lt-wrap">
        <div class="lt-section__head">
          <h2 id="writing-title" class="lt-section__title">Writing</h2>
          <NuxtLink to="/writing" class="m-link lt-section__more">All writing</NuxtLink>
        </div>
        <ul class="lt-rows" role="list">
          <li v-for="p in posts" :key="p.id">
            <LtRow :to="`/writing/${stemToSlug(p.stem)}`" :title="p.title" :meta="[fmtPostDate(p.date)]" heading-level="h3" />
          </li>
        </ul>
      </div>
    </section>

    <section id="contact" class="lt-section lt-close" aria-labelledby="contact-title">
      <div class="lt-wrap">
        <h2 id="contact-title" class="lt-section__title">Get in touch</h2>
        <a v-if="header && mailto" :href="mailto" class="m-link lt-close__email">{{ header.email }}</a>
        <ul v-if="contact" class="lt-close__links" role="list">
          <li>
            <a :href="`https://github.com/${contact.github}`" class="m-link" target="_blank" rel="noopener noreferrer">GitHub</a>
          </li>
          <li>
            <a :href="`https://linkedin.com/in/${contact.linkedin}`" class="m-link" target="_blank" rel="noopener noreferrer">LinkedIn</a>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>

<style>
/* Hero: fills the first screen under the 4.5rem header, the name block centred in it. */
:root[data-theme-name="living-type"] .lt-hero__inner {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-height: calc(100svh - 4.5rem);
  padding-block: 3rem;
}
:root[data-theme-name="living-type"] .lt-hero__rule {
  margin-block: clamp(1.25rem, 2.5vw, 2rem) clamp(1.5rem, 3vw, 2.5rem);
}
:root[data-theme-name="living-type"] .lt-hero__under {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 2rem 3rem;
  align-items: end;
}
:root[data-theme-name="living-type"] .lt-hero__lead {
  max-width: 40ch;
  margin: 0;
  color: var(--lt-ink);
  font-size: var(--lt-step-1);
  line-height: 1.45;
}
:root[data-theme-name="living-type"] .lt-hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

/* Sections */
:root[data-theme-name="living-type"] .lt-section {
  padding-block: clamp(3.5rem, 7vw, 6rem);
}
:root[data-theme-name="living-type"] .lt-section__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem 2rem;
  margin-bottom: clamp(1.5rem, 3vw, 2.5rem);
}
:root[data-theme-name="living-type"] .lt-section__title {
  margin: 0;
  color: var(--lt-ink);
  font-size: var(--lt-step-5);
  font-weight: 800;
  font-variation-settings: "opsz" 96;
  letter-spacing: -0.035em;
  line-height: 1;
}
:root[data-theme-name="living-type"] .lt-section__more {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: var(--lt-ink);
  font-weight: 600;
}

/* Close: the footer's own top margin spaces it from the page end. */
:root[data-theme-name="living-type"] .lt-close {
  padding-bottom: 0;
}
:root[data-theme-name="living-type"] .lt-close__email {
  display: inline-block;
  max-width: 100%;
  margin-top: clamp(1.5rem, 3vw, 2.5rem);
  color: var(--lt-ink);
  font-size: clamp(1.375rem, 6.4vw, 5.25rem);
  font-weight: 800;
  font-variation-settings: "opsz" 96;
  letter-spacing: -0.04em;
  line-height: 1.1;
  overflow-wrap: anywhere;
  background-size: 0 3px;
}
:root[data-theme-name="living-type"] .lt-close__email:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
:root[data-theme-name="living-type"] .lt-close__links {
  display: flex;
  gap: 0.5rem;
  margin: 1.5rem 0 0 -0.75rem;
  padding: 0;
  list-style: none;
}
:root[data-theme-name="living-type"] .lt-close__links a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding-inline: 0.75rem;
  font-weight: 600;
}

@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  :root[data-theme-name="living-type"] .lt-close__email:hover {
    background-size: 100% 3px;
  }
}

@media (max-width: 767px) {
  :root[data-theme-name="living-type"] .lt-hero__under {
    grid-template-columns: minmax(0, 1fr);
  }
  :root[data-theme-name="living-type"] .lt-hero__actions {
    flex-direction: column;
  }
  :root[data-theme-name="living-type"] .lt-hero__actions .m-btn {
    width: 100%;
  }
}
</style>
