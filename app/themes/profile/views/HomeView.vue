<script setup lang="ts">
import PfAll from "~/themes/portfolio/components/PfAll.vue";
import PfCareer from "~/themes/portfolio/components/PfCareer.vue";
import PfFacts from "~/themes/portfolio/components/PfFacts.vue";
import PfSection from "~/themes/portfolio/components/PfSection.vue";
import PfTime from "~/themes/portfolio/components/PfTime.vue";
import PfWork from "~/themes/portfolio/components/PfWork.vue";
import { useCareer } from "~/themes/portfolio/useCareer";

const { enter } = useEntrance("profile");
const { jobs } = useCareer();
const { projects } = useContentIndex();
const summary = await useAboutSummary();
</script>

<template>
  <div>
    <div class="hw-wrap pr-intro" :data-enter="enter || undefined">
      <h1 class="pf-h1">I modernize the software that companies run on</h1>
      <p class="pf-lead">{{ summary }}</p>
      <PfFacts class="m-up" />
    </div>
    <div class="pf-stick"><div class="hw-wrap"><PfTime /></div></div>
    <div class="hw-wrap">
      <PfSection v-if="projects.length" id="work" title="Selected work"><PfWork kind="tabs" /></PfSection>
      <PfSection v-if="jobs.length" id="career" title="Career"><PfCareer /></PfSection>
      <PfAll />
    </div>
  </div>
</template>

<style>
.pr-intro {
  display: grid;
  gap: 1.25rem;
  padding-block: clamp(2.5rem, 5vw, 4.5rem) 2rem;
}
.pr-intro .pf-h1 {
  font-size: clamp(2.5rem, 4.1vw, 3.875rem);
}
.pr-intro .pf-lead {
  max-width: 42rem;
}
.pr-intro .pf-strip {
  margin-top: 0.75rem;
}
</style>
