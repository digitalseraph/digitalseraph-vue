<script setup lang="ts">
import PfJob from "./PfJob.vue";
import PfTechnologies from "./PfTechnologies.vue";
import PfTimeline from "./PfTimeline.vue";
import { useCareer } from "../useCareer";

const career = useCareer();
</script>

<template>
  <div class="pf-career">
    <PfTechnologies :career="career" />
    <PfTimeline :career="career" />
    <PfJob :career="career" />
  </div>
</template>

<style>
.pf-career .pf-picked {
  min-height: 9rem;
  margin-top: 1rem;
  padding-top: 1.1rem;
  border-top: 1px solid var(--pf-rule);
}
</style>
