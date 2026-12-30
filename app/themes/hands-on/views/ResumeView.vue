<script setup lang="ts">
import HwMark from "../components/HwMark.vue";
import ResumePrintView from "~/components/resume/ResumePrintView.vue";
import { fmtDate } from "~/utils/resumeDate";

const resume = useResume();
const r = computed(() => resume.value);

function downloadPdf() {
  window.print();
}
</script>

<template>
  <div>
    <article v-if="r" class="hw-page hw-resume print:hidden">
      <div class="hw-wrap">
        <div class="hw-top">
          <h1 class="hw-page__title">{{ r.header.name }}</h1>
          <HwMark page="resume" />
        </div>
        <header class="hw-resume__head">
          <p class="hw-resume__title">{{ r.header.title }}<span v-if="r.header.subtitle">, {{ r.header.subtitle }}</span></p>
          <p class="hw-resume__meta">{{ r.header.location }}</p>
          <ul class="hw-resume__links" role="list">
            <li><a :href="`mailto:${r.header.email}`" class="m-link">{{ r.header.email }}</a></li>
            <li>
              <a :href="`https://github.com/${r.header.github}`" class="m-link" target="_blank" rel="noopener noreferrer">GitHub</a>
            </li>
            <li>
              <a :href="`https://linkedin.com/in/${r.header.linkedin}`" class="m-link" target="_blank" rel="noopener noreferrer">LinkedIn</a>
            </li>
          </ul>
          <button type="button" class="m-btn m-btn--primary hw-resume__pdf" @click="downloadPdf">Download PDF</button>
        </header>

        <section class="hw-resume__section" aria-labelledby="resume-summary">
          <h2 id="resume-summary" class="hw-resume__h2">Summary</h2>
          <p class="hw-resume__summary">{{ r.summary }}</p>
        </section>

        <section class="hw-resume__section" aria-labelledby="resume-experience">
          <h2 id="resume-experience" class="hw-resume__h2">Experience</h2>
          <ol class="hw-resume__roles" role="list">
            <li v-for="(role, i) in r.experience" :key="i" class="hw-resume__role">
              <p class="hw-resume__dates">{{ fmtDate(role.start) }} to {{ fmtDate(role.end) }}</p>
              <div class="hw-resume__body">
                <h3 class="hw-resume__h3">{{ role.role }}<span class="hw-resume__company">, {{ role.company }}</span></h3>
                <p class="hw-resume__where">{{ role.location }}</p>
                <ul class="hw-resume__bullets">
                  <li v-for="(b, bi) in role.bullets" :key="bi">{{ b }}</li>
                </ul>
                <p class="hw-resume__tech">{{ role.tech.join(", ") }}</p>
              </div>
            </li>
          </ol>
        </section>

        <section class="hw-resume__section" aria-labelledby="resume-skills">
          <h2 id="resume-skills" class="hw-resume__h2">Skills</h2>
          <dl class="hw-resume__skills">
            <div v-for="g in r.skills" :key="g.group" class="hw-resume__skill">
              <dt>{{ g.group }}</dt>
              <dd>{{ g.items.join(", ") }}</dd>
            </div>
          </dl>
        </section>

        <section class="hw-resume__section" aria-labelledby="resume-education">
          <h2 id="resume-education" class="hw-resume__h2">Education</h2>
          <ul class="hw-resume__list" role="list">
            <li v-for="(ed, i) in r.education" :key="i">
              <p class="hw-resume__item">{{ ed.degree }}<span v-if="ed.field">, {{ ed.field }}</span></p>
              <p class="hw-resume__where">{{ ed.school }}, {{ ed.location }}, {{ ed.year }}</p>
            </li>
          </ul>
        </section>

        <section v-if="r.certifications.length" class="hw-resume__section" aria-labelledby="resume-certifications">
          <h2 id="resume-certifications" class="hw-resume__h2">Certifications</h2>
          <ul class="hw-resume__list" role="list">
            <li v-for="(c, i) in r.certifications" :key="i">
              <p class="hw-resume__item">{{ c.name }}<span v-if="c.code"> ({{ c.code }})</span></p>
              <p class="hw-resume__where">Issued {{ fmtDate(c.issued) }}</p>
            </li>
          </ul>
        </section>
      </div>
    </article>
    <ResumePrintView />
  </div>
</template>

<style>
.hw-shell .hw-resume__head {
  display: grid;
  justify-items: start;
  gap: 0.25rem;
}
.hw-shell .hw-resume__title {
  margin: 0;
  color: var(--hw-ink);
  font-size: var(--hw-step-2);
  font-weight: 600;
  letter-spacing: -0.02em;
}
.hw-shell .hw-resume__meta {
  margin: 0;
  color: var(--hw-muted);
}
.hw-shell .hw-resume__links {
  display: flex;
  flex-wrap: wrap;
  gap: 0 1.5rem;
  margin: 0.5rem 0 1rem;
  padding: 0;
  list-style: none;
}
.hw-shell .hw-resume__links a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-weight: 600;
}

.hw-shell .hw-resume__section {
  margin-top: clamp(2.5rem, 5vw, 4rem);
  padding-top: 1.25rem;
  border-top: 1px solid var(--hw-line);
}
.hw-shell .hw-resume__h2 {
  margin: 0 0 1.5rem;
  color: var(--accent);
  font-size: var(--hw-step-3);
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1;
}
.hw-shell .hw-resume__summary {
  max-width: 68ch;
  margin: 0;
  color: var(--hw-ink);
  font-size: var(--hw-step-1);
  line-height: 1.6;
}

.hw-shell .hw-resume__roles,
.hw-shell .hw-resume__list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.hw-shell .hw-resume__role {
  display: grid;
  grid-template-columns: 11rem minmax(0, 1fr);
  gap: 0.5rem 2.5rem;
  padding-block: 1.75rem;
  border-top: 1px solid var(--hw-line);
}
.hw-shell .hw-resume__role:first-child {
  padding-top: 0;
  border-top: 0;
}
.hw-shell .hw-resume__dates {
  margin: 0.35rem 0 0;
  color: var(--hw-muted);
  font-variant-numeric: tabular-nums;
}
.hw-shell .hw-resume__body {
  min-width: 0;
}
.hw-shell .hw-resume__h3 {
  margin: 0;
  color: var(--hw-ink);
  font-size: var(--hw-step-2);
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
}
.hw-shell .hw-resume__company {
  color: var(--hw-muted);
  font-weight: 500;
}
.hw-shell .hw-resume__where {
  margin: 0.25rem 0 0;
  color: var(--hw-muted);
}
.hw-shell .hw-resume__bullets {
  max-width: 68ch;
  margin: 1rem 0 0;
  padding-left: 1.25rem;
  color: var(--hw-ink);
  line-height: 1.55;
}
.hw-shell .hw-resume__bullets li + li {
  margin-top: 0.5rem;
}
.hw-shell .hw-resume__bullets li::marker {
  color: var(--accent);
}
.hw-shell .hw-resume__tech {
  max-width: 68ch;
  margin: 1rem 0 0;
  color: var(--hw-muted);
  font-size: 0.9375rem;
}

.hw-shell .hw-resume__skills {
  display: grid;
  margin: 0;
}
.hw-shell .hw-resume__skill {
  display: grid;
  grid-template-columns: 11rem minmax(0, 1fr);
  gap: 0.25rem 2.5rem;
  padding-block: 1rem;
  border-top: 1px solid var(--hw-line);
}
.hw-shell .hw-resume__skill:first-child {
  padding-top: 0;
  border-top: 0;
}
.hw-shell .hw-resume__skill dt {
  color: var(--hw-ink);
  font-weight: 600;
}
.hw-shell .hw-resume__skill dd {
  max-width: 68ch;
  margin: 0;
  color: var(--hw-muted);
}

.hw-shell .hw-resume__list li + li {
  margin-top: 1.25rem;
}
.hw-shell .hw-resume__item {
  margin: 0;
  color: var(--hw-ink);
  font-weight: 600;
}

@media (max-width: 767px) {
  .hw-shell .hw-resume__role,
  .hw-shell .hw-resume__skill {
    grid-template-columns: minmax(0, 1fr);
  }
  .hw-shell .hw-resume__dates {
    margin-top: 0;
  }
  .hw-shell .hw-resume__pdf {
    width: 100%;
  }
}
</style>
