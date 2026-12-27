<script setup lang="ts">
import DbBoard from "../components/DbBoard.vue";
import DbRow from "../components/DbRow.vue";
import DbStackBoard from "../components/DbStackBoard.vue";
import { useBoard } from "~/composables/useBoard";
import { useFeaturedWork, useRecentPosts } from "~/composables/useHomeContent";
import { fmtPostDate } from "~/utils/postDate";
import { stemToSlug } from "~/utils/slug";

const { enter } = useEntrance("departures-board");
const resume = useResume();
const board = await useBoard();
const { data: about } = await useAsyncData("about-summary", () => queryCollection("about").select("summary").first());
const projects = await useFeaturedWork();
const posts = await useRecentPosts(3);

const header = computed(() => resume.value?.header);
const contact = computed(() => resume.value?.contact);
const skills = computed(() => resume.value?.skills ?? []);
const mailto = computed(() => (header.value ? `mailto:${header.value.email}` : undefined));

const boardRows = computed(() =>
  board.value
    ? [
        { text: board.value.name, as: "h1" as const, size: "name" as const },
        { text: board.value.title, as: "p" as const, size: "title" as const },
        { text: board.value.status, as: "p" as const, size: "status" as const },
      ]
    : [],
);
</script>

<template>
  <div class="db-home">
    <section class="db-hero" aria-label="Introduction" :data-enter="enter || undefined">
      <div class="db-wrap db-hero__inner">
        <DbBoard :rows="boardRows" :enter="enter" />
        <div class="db-hero__foot">
          <p v-if="about?.summary" class="m-up db-hero__lead" style="--d: 900">{{ about.summary }}</p>
          <div class="db-hero__actions">
            <NuxtLink to="/resume" class="m-btn m-btn--primary m-up" style="--d: 960">View résumé</NuxtLink>
            <a v-if="mailto" :href="mailto" class="m-btn m-btn--secondary m-up" style="--d: 960">Email me</a>
          </div>
        </div>
      </div>
    </section>

    <section id="work" class="db-section" aria-labelledby="work-title">
      <div class="db-wrap">
        <div class="db-section__head">
          <h2 id="work-title" class="db-section__title">Departures</h2>
          <NuxtLink to="/work" class="m-link db-section__more">All work</NuxtLink>
        </div>
        <div class="db-cols db-row--2" aria-hidden="true">
          <span>Year</span><span>Project</span><span>Role</span>
        </div>
        <ul class="db-rows" role="list">
          <li v-for="p in projects" :key="p.id">
            <DbRow
              :to="`/work/${stemToSlug(p.stem)}`"
              :title="p.title"
              :cells="[
                { label: 'Year', value: String(p.year) },
                { label: 'Role', value: p.role },
              ]"
              heading-level="h3"
            />
          </li>
        </ul>
      </div>
    </section>

    <section v-if="skills.length" id="stack" class="db-section" aria-labelledby="stack-title">
      <div class="db-wrap">
        <div class="db-section__head">
          <h2 id="stack-title" class="db-section__title">The stack</h2>
        </div>
        <DbStackBoard :groups="skills" />
      </div>
    </section>

    <section v-if="posts.length" id="writing" class="db-section" aria-labelledby="writing-title">
      <div class="db-wrap">
        <div class="db-section__head">
          <h2 id="writing-title" class="db-section__title">Writing</h2>
          <NuxtLink to="/writing" class="m-link db-section__more">All writing</NuxtLink>
        </div>
        <div class="db-cols db-row--1" aria-hidden="true">
          <span>Date</span><span>Post</span>
        </div>
        <ul class="db-rows" role="list">
          <li v-for="p in posts" :key="p.id">
            <DbRow
              :to="`/writing/${stemToSlug(p.stem)}`"
              :title="p.title"
              :cells="[{ label: 'Date', value: fmtPostDate(p.date) }]"
              heading-level="h3"
            />
          </li>
        </ul>
      </div>
    </section>

    <section id="contact" class="db-section db-close" aria-labelledby="contact-title">
      <div class="db-wrap">
        <h2 id="contact-title" class="db-section__title">Get in touch</h2>
        <a v-if="header && mailto" :href="mailto" class="m-link db-close__email">{{ header.email }}</a>
        <ul v-if="contact" class="db-close__links" role="list">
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
/* Hero: the board, then its foot (lead and actions). Sized to its content, like a board on a wall,
   so the first departures row shows below it and the page reads as one timetable. */
:root[data-theme-name="departures-board"] .db-hero__inner {
  padding-block: clamp(3.5rem, 12vh, 8rem) clamp(1rem, 4vh, 2.5rem);
}
:root[data-theme-name="departures-board"] .db-hero__foot {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 1.5rem 3rem;
  align-items: end;
  margin-top: clamp(2.5rem, 5vw, 3.5rem);
  padding-top: clamp(1.5rem, 3vw, 2rem);
  border-top: 1px solid var(--db-line);
}
:root[data-theme-name="departures-board"] .db-hero__lead {
  max-width: 46ch;
  margin: 0;
  color: var(--db-muted);
  font-size: 1.0625rem;
  line-height: 1.6;
}
:root[data-theme-name="departures-board"] .db-hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

/* Sections */
:root[data-theme-name="departures-board"] .db-section {
  padding-block: clamp(2.5rem, 5vw, 4rem);
}
:root[data-theme-name="departures-board"] .db-section__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 2rem;
  margin-bottom: clamp(1.5rem, 3vw, 2.25rem);
}
:root[data-theme-name="departures-board"] .db-section__title {
  margin: 0;
  color: var(--db-ink);
  font-family: var(--font-mono);
  font-size: clamp(1rem, 2.6vw, 1.25rem);
  font-weight: 500;
  line-height: 1.3;
  text-transform: uppercase;
}
:root[data-theme-name="departures-board"] .db-section__more {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  color: var(--db-ink);
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  font-weight: 500;
}

/* Close: the footer's own top margin spaces it from the page end. */
:root[data-theme-name="departures-board"] .db-close {
  padding-bottom: 0;
}
:root[data-theme-name="departures-board"] .db-close__email {
  display: inline-block;
  max-width: 100%;
  margin-top: clamp(1.5rem, 3vw, 2.25rem);
  color: var(--db-ink);
  font-family: var(--font-mono);
  font-size: clamp(1rem, 4.4vw, 3rem);
  font-weight: 500;
  line-height: 1.2;
  overflow-wrap: anywhere;
  background-size: 0 2px;
}
:root[data-theme-name="departures-board"] .db-close__links {
  display: flex;
  gap: 0.5rem;
  /* Pull the first link's padding back so its text meets the content edge. */
  margin: 1.25rem 0 0 -0.75rem;
  padding: 0;
  list-style: none;
}
:root[data-theme-name="departures-board"] .db-close__links a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding-inline: 0.75rem;
  font-family: var(--font-mono);
  font-size: 0.8125rem;
  font-weight: 500;
}

@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
  :root[data-theme-name="departures-board"] .db-close__email:hover {
    background-size: 100% 2px;
  }
}

@media (max-width: 767px) {
  :root[data-theme-name="departures-board"] .db-hero__foot {
    grid-template-columns: minmax(0, 1fr);
  }
  :root[data-theme-name="departures-board"] .db-hero__actions {
    flex-direction: column;
  }
  :root[data-theme-name="departures-board"] .db-hero__actions .m-btn {
    width: 100%;
  }
}
</style>
