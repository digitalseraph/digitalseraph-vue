<script setup lang="ts">
import PfAll from "~/themes/portfolio/components/PfAll.vue";
import PfCareer from "~/themes/portfolio/components/PfCareer.vue";
import PfEnd from "~/themes/portfolio/components/PfEnd.vue";
import PfFacts from "~/themes/portfolio/components/PfFacts.vue";
import PfPhoto from "~/themes/portfolio/components/PfPhoto.vue";
import PfSection from "~/themes/portfolio/components/PfSection.vue";
import PfTime from "~/themes/portfolio/components/PfTime.vue";
import PfWork from "~/themes/portfolio/components/PfWork.vue";
import { useCareer } from "~/themes/portfolio/useCareer";

const { enter } = useEntrance("portrait");
const summary = await useAboutSummary();
const { role, jobs } = useCareer();
const { projects } = useContentIndex();
</script>

<template>
  <div>
    <div class="pt-hero" :data-enter="enter || undefined">
      <div class="pt-hero__text">
        <h1 class="pf-h1">I modernize the software that companies run on</h1>
        <p class="pf-lead"><strong v-if="role">{{ role }}</strong>{{ summary }}</p>
        <div class="pf-row">
          <a href="#work" class="m-btn m-btn--primary">See my work</a>
          <NuxtLink to="/resume" class="m-btn m-btn--secondary">View résumé</NuxtLink>
        </div>
      </div>
      <PfPhoto class="m-up" />
    </div>
    <div class="pt-facts"><div class="hw-wrap"><PfFacts /></div></div>
    <div class="pf-stick"><div class="hw-wrap"><PfTime /></div></div>
    <div class="hw-wrap">
      <PfSection v-if="projects.length" id="work" title="Selected work"><PfWork kind="folds" /></PfSection>
      <PfSection v-if="jobs.length" id="career" title="Career"><PfCareer /></PfSection>
      <PfAll />
    </div>
    <PfEnd />
  </div>
</template>

<style>
.pt-hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 42vw);
  min-height: min(100svh - 10rem, 46rem);
}
.pt-hero:not(:has(.pf-photo)) {
  grid-template-columns: minmax(0, 1fr);
}
.pt-hero__text {
  display: grid;
  gap: 1.5rem;
  align-self: center;
  padding: 2.5rem 3rem 2.5rem max(2rem, calc((100vw - 90rem) / 2 + 2rem));
}
.pt-hero .pf-lead {
  max-width: 34rem;
}
/* The photo gives way to the text, never the other way round. */
.pt-hero .pf-photo {
  position: relative;
}
.pt-hero .pf-photo img {
  position: absolute;
  inset: 0;
}
.pt-facts {
  padding-block: 1.4rem;
  background: var(--hw-surface);
}
@media (max-width: 899px) {
  .pt-hero {
    grid-template-columns: minmax(0, 1fr);
    min-height: 0;
  }
  .pt-hero__text {
    padding: 2rem 1.5rem 2.5rem;
  }
  .pt-hero .pf-photo {
    order: -1;
    height: min(68vw, 26rem);
  }
}
</style>
