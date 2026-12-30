<script setup lang="ts">
import PfAll from "~/themes/portfolio/components/PfAll.vue";
import PfEmail from "~/themes/portfolio/components/PfEmail.vue";
import PfJob from "~/themes/portfolio/components/PfJob.vue";
import PfPhoto from "~/themes/portfolio/components/PfPhoto.vue";
import PfSection from "~/themes/portfolio/components/PfSection.vue";
import PfTechnologies from "~/themes/portfolio/components/PfTechnologies.vue";
import PfTime from "~/themes/portfolio/components/PfTime.vue";
import PfTimeline from "~/themes/portfolio/components/PfTimeline.vue";
import PfWorkRead from "~/themes/portfolio/components/PfWorkRead.vue";
import PfWorkTabs from "~/themes/portfolio/components/PfWorkTabs.vue";
import { useCareer } from "~/themes/portfolio/useCareer";
import { useDepth } from "~/themes/portfolio/useDepth";

const { enter } = useEntrance("one-screen");
const resume = useResume();
const { projects } = useContentIndex();
const career = useCareer();
const { jobs } = career;
const depth = useDepth();
</script>

<template>
  <div>
    <div class="os" :data-enter="enter || undefined">
      <div class="os-me pf-on-deep">
        <PfPhoto class="m-up" />
        <div class="os-me__text">
          <h1 class="os-me__name">{{ resume?.header.name ?? "David Miller" }}</h1>
          <p v-if="resume">{{ career.role.value.replace(/\.$/, "") }}. I modernize the software that companies run on.</p>
          <PfEmail />
          <NuxtLink to="/resume" class="m-btn m-btn--secondary">View résumé</NuxtLink>
        </div>
      </div>
      <section v-if="projects.length" class="os-work" aria-labelledby="os-work-title">
        <h2 id="os-work-title" class="sr-only">Selected work</h2>
        <PfWorkTabs :projects="projects" />
      </section>
      <section class="os-side" aria-labelledby="os-side-title">
        <h2 id="os-side-title" class="os-title">Where I used it</h2>
        <PfTechnologies v-if="jobs.length" :career="career" />
        <PfTime />
      </section>
      <section v-if="jobs.length" class="os-career" aria-labelledby="os-career-title">
        <h2 id="os-career-title" class="sr-only">Career</h2>
        <PfJob :career="career" />
        <PfTimeline :career="career" />
      </section>
    </div>
    <div class="hw-wrap">
      <PfSection v-if="depth > 0 && projects.length" id="work" class="pf-swap" title="The work in detail">
        <PfWorkRead :projects="depth === 2 ? projects : projects.slice(0, 3)" />
        <NuxtLink v-if="depth === 1 && projects.length > 3" to="/work" class="m-link pf-more">All work</NuxtLink>
      </PfSection>
      <PfAll />
    </div>
  </div>
</template>

<style>
.os {
  display: grid;
  grid-template: "me work side" 1fr "career career career" auto / 18.5rem minmax(0, 1fr) 20rem;
  gap: 12px;
  min-height: calc(100svh - 4.5rem - 1px);
  padding: 12px;
}
.os > * {
  min-width: 0;
  border-radius: 14px;
}
.os > :not(.os-me) {
  background: var(--hw-surface);
}
.os-me {
  display: flex;
  grid-area: me;
  flex-direction: column;
  overflow: hidden;
}
.os-me .pf-photo {
  position: relative;
  flex: 1 1 0;
  min-height: 10rem;
}
.os-me .pf-photo img {
  position: absolute;
  inset: 0;
}
.os-me__text {
  display: grid;
  gap: 0.5rem;
  padding: 1rem 1.25rem 1.25rem;
}
.os-me__name {
  margin: 0;
  font-size: 2rem;
  font-weight: var(--hw-title-weight);
  letter-spacing: -0.04em;
  line-height: 1.1;
}
.os-me p {
  margin: 0 0 0.4rem;
  font-size: 1rem;
  line-height: 1.4;
}
.os-me .m-btn {
  padding-inline: 0.5rem;
  font-size: 0.9375rem;
}
.os-work {
  display: grid;
  grid-area: work;
  padding: 0.75rem 1.5rem 1.25rem;
}
.os-side {
  display: flex;
  grid-area: side;
  flex-direction: column;
  padding: 1.25rem 1.5rem;
}
.os-title,
.os-side .pf-time__ask {
  margin: 0 0 0.75rem;
  color: var(--hw-ink);
  font-size: 1.1875rem;
  font-weight: var(--hw-title-weight);
  letter-spacing: -0.015em;
}
.os-side .pf-chips button {
  padding-inline: 0.75rem;
  font-size: 0.9375rem;
}
.os-side .pf-news {
  min-height: 3em;
}
.os-side .pf-time {
  display: block;
  margin-top: auto;
  padding-top: 1rem;
  border-top: 1px solid var(--pf-rule);
}
.os-side .pf-seg button {
  padding: 0;
  font-size: 0.9375rem;
}
.os-career {
  display: grid;
  grid-area: career;
  grid-template-columns: 19rem minmax(0, 1fr);
  gap: 1.5rem;
  padding: 1rem 1.5rem;
}
.os-career .pf-picked {
  font-size: 0.9375rem;
  line-height: 1.45;
}
/* The start is enough here; the résumé has the rest. */
.os-career .pf-text {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 4;
}
/* Below the panels there is no panel under a drawing, so it needs a stronger ground. */
:root[data-theme-name="one-screen"] .pf-read .pf-show {
  background: var(--pf-fill);
}
@media (max-width: 1149px) {
  .os {
    grid-template: "me" auto "work" auto "side" auto "career" auto / minmax(0, 1fr);
  }
  .os-me .pf-photo {
    flex: none;
    height: min(62vw, 24rem);
  }
  .os-side .pf-time {
    margin-top: 0.5rem;
  }
}
@media (max-width: 767px) {
  .os-career {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
  }
  .os-career .pf-text {
    display: block;
  }
  .os-work,
  .os-side,
  .os-career {
    padding-inline: 1.125rem;
  }
}
</style>
