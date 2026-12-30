<script setup lang="ts">
import PfAll from "~/themes/portfolio/components/PfAll.vue";
import PfCareer from "~/themes/portfolio/components/PfCareer.vue";
import PfEnd from "~/themes/portfolio/components/PfEnd.vue";
import PfPhoto from "~/themes/portfolio/components/PfPhoto.vue";
import PfSection from "~/themes/portfolio/components/PfSection.vue";
import PfTime from "~/themes/portfolio/components/PfTime.vue";
import PfWork from "~/themes/portfolio/components/PfWork.vue";
import { useCareer } from "~/themes/portfolio/useCareer";

const { enter } = useEntrance("reading");
const summary = await useAboutSummary();
const { role, jobs } = useCareer();
const { projects } = useContentIndex();
</script>

<template>
  <div class="rd-home">
    <div class="hw-wrap rd-hero" :data-enter="enter || undefined">
      <div class="rd-hero__text">
        <h1 class="pf-h1">I modernize the software that companies run on</h1>
        <p class="pf-lead"><strong v-if="role">{{ role }}</strong>{{ summary }}</p>
        <div class="pf-row">
          <a href="#work" class="m-btn m-btn--primary">See my work</a>
          <NuxtLink to="/resume" class="m-btn m-btn--secondary">View résumé</NuxtLink>
        </div>
      </div>
      <PfPhoto class="m-up" />
    </div>
    <div class="pf-stick"><div class="hw-wrap"><PfTime /></div></div>
    <div class="hw-wrap">
      <PfSection v-if="projects.length" id="work" title="Selected work"><PfWork kind="read" /></PfSection>
      <PfSection v-if="jobs.length" id="career" title="Career"><PfCareer /></PfSection>
      <PfAll />
    </div>
    <PfEnd />
  </div>
</template>

<style>
:root[data-theme-name="reading"] .hw-shell .hw-wrap {
  max-width: 76rem;
}
:root[data-theme-name="reading"] .hw-shell {
  font-size: 1.125rem;
}
.rd-home .pf-h1 {
  font-size: clamp(2.5rem, 4.8vw, 4.375rem);
  letter-spacing: -0.03em;
}
.rd-hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 21rem;
  gap: clamp(2rem, 5vw, 4rem);
  align-items: center;
  padding-block: clamp(1.5rem, 3vw, 2.5rem) 2.75rem;
}
.rd-hero:not(:has(.pf-photo)) {
  grid-template-columns: minmax(0, 1fr);
}
.rd-hero__text {
  display: grid;
  gap: 1.5rem;
}
.rd-hero .pf-lead {
  max-width: 37rem;
  font-size: 1.375rem;
}
.rd-hero .pf-photo {
  height: 26.25rem;
  border-radius: 0.875rem;
}
.rd-home .pf-stick {
  border-top: 1px solid var(--pf-rule);
}
/* The title of a part stands beside it. */
.rd-home .pf-section {
  display: grid;
  grid-template-columns: 11rem minmax(0, 1fr);
  gap: 1rem 3rem;
}
.rd-home .pf-section > .pf-h2 {
  font-size: 1.625rem;
  letter-spacing: -0.015em;
}
.rd-home .pf-read > li {
  grid-template-columns: minmax(0, 1fr) minmax(0, 20rem);
}
.rd-home :is(.pf-read, .pf-brief, .pf-jobs, .pf-posts) > li:first-child {
  padding-top: 0;
  border-top: 0;
}
.rd-home :is(.pf-jobs > li, .pf-skills div) {
  grid-template-columns: minmax(0, 1fr);
}
@media (max-width: 899px) {
  .rd-hero,
  .rd-home .pf-section,
  .rd-home .pf-read > li {
    grid-template-columns: minmax(0, 1fr);
  }
  .rd-hero .pf-photo {
    order: -1;
    width: 7rem;
    height: 7rem;
    border-radius: 50%;
  }
  .rd-hero .pf-lead {
    font-size: 1.25rem;
  }
}
</style>
