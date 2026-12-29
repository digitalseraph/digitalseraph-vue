<script setup lang="ts">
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
    <article v-if="r" class="lt-page lt-resume print:hidden">
      <div class="lt-wrap">
        <header class="lt-resume__head">
          <h1 class="lt-page__title lt-resume__name">{{ r.header.name }}</h1>
          <p class="lt-resume__title">{{ r.header.title }}<span v-if="r.header.subtitle">, {{ r.header.subtitle }}</span></p>
          <p class="lt-resume__meta">{{ r.header.location }}</p>
          <ul class="lt-resume__links" role="list">
            <li><a :href="`mailto:${r.header.email}`" class="m-link">{{ r.header.email }}</a></li>
            <li>
              <a :href="`https://github.com/${r.header.github}`" class="m-link" target="_blank" rel="noopener noreferrer">GitHub</a>
            </li>
            <li>
              <a :href="`https://linkedin.com/in/${r.header.linkedin}`" class="m-link" target="_blank" rel="noopener noreferrer">LinkedIn</a>
            </li>
          </ul>
          <button type="button" class="m-btn m-btn--primary lt-resume__pdf" @click="downloadPdf">Download PDF</button>
        </header>

        <section class="lt-resume__section" aria-labelledby="resume-summary">
          <h2 id="resume-summary" class="lt-resume__h2">Summary</h2>
          <p class="lt-resume__summary">{{ r.summary }}</p>
        </section>

        <section class="lt-resume__section" aria-labelledby="resume-experience">
          <h2 id="resume-experience" class="lt-resume__h2">Experience</h2>
          <ol class="lt-resume__roles" role="list">
            <li v-for="(role, i) in r.experience" :key="i" class="lt-resume__role">
              <p class="lt-resume__dates">{{ fmtDate(role.start) }} to {{ fmtDate(role.end) }}</p>
              <div class="lt-resume__body">
                <h3 class="lt-resume__h3">{{ role.role }}<span class="lt-resume__company">, {{ role.company }}</span></h3>
                <p class="lt-resume__where">{{ role.location }}</p>
                <ul class="lt-resume__bullets">
                  <li v-for="(b, bi) in role.bullets" :key="bi">{{ b }}</li>
                </ul>
                <p class="lt-resume__tech">{{ role.tech.join(", ") }}</p>
              </div>
            </li>
          </ol>
        </section>

        <section class="lt-resume__section" aria-labelledby="resume-skills">
          <h2 id="resume-skills" class="lt-resume__h2">Skills</h2>
          <dl class="lt-resume__skills">
            <div v-for="g in r.skills" :key="g.group" class="lt-resume__skill">
              <dt>{{ g.group }}</dt>
              <dd>{{ g.items.join(", ") }}</dd>
            </div>
          </dl>
        </section>

        <section class="lt-resume__section" aria-labelledby="resume-education">
          <h2 id="resume-education" class="lt-resume__h2">Education</h2>
          <ul class="lt-resume__list" role="list">
            <li v-for="(ed, i) in r.education" :key="i">
              <p class="lt-resume__item">{{ ed.degree }}<span v-if="ed.field">, {{ ed.field }}</span></p>
              <p class="lt-resume__where">{{ ed.school }}, {{ ed.location }}, {{ ed.year }}</p>
            </li>
          </ul>
        </section>

        <section v-if="r.certifications.length" class="lt-resume__section" aria-labelledby="resume-certifications">
          <h2 id="resume-certifications" class="lt-resume__h2">Certifications</h2>
          <ul class="lt-resume__list" role="list">
            <li v-for="(c, i) in r.certifications" :key="i">
              <p class="lt-resume__item">{{ c.name }}<span v-if="c.code"> ({{ c.code }})</span></p>
              <p class="lt-resume__where">Issued {{ fmtDate(c.issued) }}</p>
            </li>
          </ul>
        </section>
      </div>
    </article>
    <ResumePrintView />
  </div>
</template>

<style>
:root[data-theme-name="living-type"] .lt-resume__head {
  display: grid;
  justify-items: start;
  gap: 0.25rem;
}
:root[data-theme-name="living-type"] .lt-resume__name {
  margin-bottom: 0.5rem;
}
:root[data-theme-name="living-type"] .lt-resume__title {
  margin: 0;
  color: var(--lt-ink);
  font-size: var(--lt-step-2);
  font-weight: 600;
  letter-spacing: -0.02em;
}
:root[data-theme-name="living-type"] .lt-resume__meta {
  margin: 0;
  color: var(--lt-muted);
}
:root[data-theme-name="living-type"] .lt-resume__links {
  display: flex;
  flex-wrap: wrap;
  gap: 0 1.5rem;
  margin: 0.5rem 0 1rem;
  padding: 0;
  list-style: none;
}
:root[data-theme-name="living-type"] .lt-resume__links a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-weight: 600;
}

:root[data-theme-name="living-type"] .lt-resume__section {
  margin-top: clamp(2.5rem, 5vw, 4rem);
  padding-top: 1.25rem;
  border-top: 1px solid var(--lt-line);
}
:root[data-theme-name="living-type"] .lt-resume__h2 {
  margin: 0 0 1.5rem;
  color: var(--accent);
  font-size: var(--lt-step-3);
  font-weight: 700;
  font-variation-settings: "opsz" 48;
  letter-spacing: -0.02em;
  line-height: 1;
}
:root[data-theme-name="living-type"] .lt-resume__summary {
  max-width: 68ch;
  margin: 0;
  color: var(--lt-ink);
  font-size: var(--lt-step-1);
  line-height: 1.6;
}

:root[data-theme-name="living-type"] .lt-resume__roles,
:root[data-theme-name="living-type"] .lt-resume__list {
  margin: 0;
  padding: 0;
  list-style: none;
}
:root[data-theme-name="living-type"] .lt-resume__role {
  display: grid;
  grid-template-columns: 11rem minmax(0, 1fr);
  gap: 0.5rem 2.5rem;
  padding-block: 1.75rem;
  border-top: 1px solid var(--lt-line);
}
:root[data-theme-name="living-type"] .lt-resume__role:first-child {
  padding-top: 0;
  border-top: 0;
}
:root[data-theme-name="living-type"] .lt-resume__dates {
  margin: 0.35rem 0 0;
  color: var(--lt-muted);
  font-variant-numeric: tabular-nums;
}
:root[data-theme-name="living-type"] .lt-resume__body {
  min-width: 0;
}
:root[data-theme-name="living-type"] .lt-resume__h3 {
  margin: 0;
  color: var(--lt-ink);
  font-size: var(--lt-step-2);
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1.2;
}
:root[data-theme-name="living-type"] .lt-resume__company {
  color: var(--lt-muted);
  font-weight: 500;
}
:root[data-theme-name="living-type"] .lt-resume__where {
  margin: 0.25rem 0 0;
  color: var(--lt-muted);
}
:root[data-theme-name="living-type"] .lt-resume__bullets {
  max-width: 68ch;
  margin: 1rem 0 0;
  padding-left: 1.25rem;
  color: var(--lt-ink);
  line-height: 1.55;
}
:root[data-theme-name="living-type"] .lt-resume__bullets li + li {
  margin-top: 0.5rem;
}
:root[data-theme-name="living-type"] .lt-resume__bullets li::marker {
  color: var(--accent);
}
:root[data-theme-name="living-type"] .lt-resume__tech {
  max-width: 68ch;
  margin: 1rem 0 0;
  color: var(--lt-muted);
  font-size: 0.9375rem;
}

:root[data-theme-name="living-type"] .lt-resume__skills {
  display: grid;
  margin: 0;
}
:root[data-theme-name="living-type"] .lt-resume__skill {
  display: grid;
  grid-template-columns: 11rem minmax(0, 1fr);
  gap: 0.25rem 2.5rem;
  padding-block: 1rem;
  border-top: 1px solid var(--lt-line);
}
:root[data-theme-name="living-type"] .lt-resume__skill:first-child {
  padding-top: 0;
  border-top: 0;
}
:root[data-theme-name="living-type"] .lt-resume__skill dt {
  color: var(--lt-ink);
  font-weight: 600;
}
:root[data-theme-name="living-type"] .lt-resume__skill dd {
  max-width: 68ch;
  margin: 0;
  color: var(--lt-muted);
}

:root[data-theme-name="living-type"] .lt-resume__list li + li {
  margin-top: 1.25rem;
}
:root[data-theme-name="living-type"] .lt-resume__item {
  margin: 0;
  color: var(--lt-ink);
  font-weight: 600;
}

@media (max-width: 767px) {
  :root[data-theme-name="living-type"] .lt-resume__role,
  :root[data-theme-name="living-type"] .lt-resume__skill {
    grid-template-columns: minmax(0, 1fr);
  }
  :root[data-theme-name="living-type"] .lt-resume__dates {
    margin-top: 0;
  }
  :root[data-theme-name="living-type"] .lt-resume__pdf {
    width: 100%;
  }
}
</style>
