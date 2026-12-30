<script setup lang="ts">
import PfSection from "./PfSection.vue";
import { useDepth } from "../useDepth";
import { fmtDate } from "~/utils/resumeDate";
import { fmtPostDate } from "~/utils/postDate";

/** What only a visitor with all the time gets to see: every job in full, the skills, and the latest posts. */
const resume = useResume();
const { posts } = useContentIndex();
const depth = useDepth();
</script>

<template>
  <div v-if="depth === 2" class="pf-swap">
    <PfSection v-if="resume" id="jobs" title="Every job">
      <ol class="pf-jobs" role="list">
        <li v-for="job in resume.experience" :key="`${job.company} ${job.start} ${job.role}`">
          <div>
            <h3 class="pf-h3">{{ job.company }}</h3>
            <p class="pf-jobs__meta">{{ job.role }}</p>
            <p class="pf-jobs__meta">{{ fmtDate(job.start) }} to {{ fmtDate(job.end) }}</p>
          </div>
          <ul class="pf-jobs__points">
            <li v-for="point in job.bullets" :key="point">{{ point }}</li>
          </ul>
        </li>
      </ol>
    </PfSection>
    <PfSection v-if="resume" id="skills" title="Skills">
      <dl class="pf-skills">
        <div v-for="g in resume.skills" :key="g.group"><dt>{{ g.group }}</dt><dd>{{ g.items.join(", ") }}</dd></div>
      </dl>
    </PfSection>
    <PfSection v-if="posts.length" id="writing" title="Writing">
      <ul class="pf-posts" role="list">
        <li v-for="p in posts.slice(0, 3)" :key="p.slug">
          <NuxtLink :to="`/writing/${p.slug}`" class="m-link">{{ p.title }}</NuxtLink><span>{{ fmtPostDate(p.date) }}</span>
        </li>
      </ul>
    </PfSection>
  </div>
</template>

<style>
.pf-jobs,
.pf-posts {
  margin: 0;
  padding: 0;
  list-style: none;
}
.pf-jobs > li {
  display: grid;
  grid-template-columns: minmax(0, 18rem) minmax(0, 1fr);
  gap: 0.75rem 2.5rem;
  padding: 1.5rem 0;
  border-top: 1px solid var(--pf-rule);
}
.pf-jobs__meta {
  margin: 0.15rem 0 0;
  color: var(--hw-muted);
}
.pf-jobs__points {
  display: grid;
  gap: 0.5rem;
  max-width: 46rem;
  margin: 0;
  padding-left: 1.1rem;
}
.pf-jobs__points li::marker {
  color: var(--accent);
}
.pf-skills {
  display: grid;
  gap: 1rem;
  margin: 0;
}
.pf-skills div {
  display: grid;
  grid-template-columns: minmax(0, 18rem) minmax(0, 1fr);
  gap: 0.15rem 2.5rem;
}
.pf-skills dt {
  font-weight: 650;
}
.pf-skills dd {
  max-width: 46rem;
  margin: 0;
  color: var(--hw-muted);
}
.pf-posts li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0 2rem;
  border-top: 1px solid var(--pf-rule);
}
.pf-posts a {
  display: inline-flex;
  align-items: center;
  min-height: 3.25rem;
  font-weight: 650;
}
.pf-posts span {
  color: var(--hw-muted);
}
@media (max-width: 899px) {
  .pf-jobs > li,
  .pf-skills div {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
