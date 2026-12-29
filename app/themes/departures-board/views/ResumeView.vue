<script setup lang="ts">
import ResumePrintView from "~/components/resume/ResumePrintView.vue";
import { fmtDate } from "~/utils/resumeDate";
import DbBoard from "../components/DbBoard.vue";

const resume = useResume();
const r = computed(() => resume.value);

function downloadPdf() {
  window.print();
}
</script>

<template>
  <div>
    <article v-if="r" class="db-page db-resume print:hidden">
      <div class="db-wrap">
        <header class="db-resume__head">
          <div class="db-page__title">
            <DbBoard :rows="[{ text: r.header.name, as: 'h1', size: 'title' }]" :enter="false" />
          </div>
          <p class="db-resume__title">{{ r.header.title }}<span v-if="r.header.subtitle">, {{ r.header.subtitle }}</span></p>
          <p class="db-resume__meta">{{ r.header.location }}</p>
          <ul class="db-resume__links" role="list">
            <li><a :href="`mailto:${r.header.email}`" class="m-link">{{ r.header.email }}</a></li>
            <li>
              <a :href="`https://github.com/${r.header.github}`" class="m-link" target="_blank" rel="noopener noreferrer">GitHub</a>
            </li>
            <li>
              <a :href="`https://linkedin.com/in/${r.header.linkedin}`" class="m-link" target="_blank" rel="noopener noreferrer">LinkedIn</a>
            </li>
          </ul>
          <button type="button" class="m-btn m-btn--primary db-resume__pdf" @click="downloadPdf">Download PDF</button>
        </header>

        <section class="db-resume__section" aria-labelledby="resume-summary">
          <DbBoard :rows="[{ text: 'Summary', id: 'resume-summary', as: 'h2', size: 'status' }]" :enter="false" />
          <p class="db-resume__summary">{{ r.summary }}</p>
        </section>

        <section class="db-resume__section" aria-labelledby="resume-experience">
          <DbBoard :rows="[{ text: 'Experience', id: 'resume-experience', as: 'h2', size: 'status' }]" :enter="false" />
          <ol class="db-rows db-resume__roles" role="list">
            <li v-for="(role, i) in r.experience" :key="i" class="db-resume__entry">
              <div class="db-row db-row--2 db-resume__role">
                <h3 class="db-row__title">{{ role.role }}, {{ role.company }}</h3>
                <span class="db-row__cell">
                  <span class="sr-only">Dates: </span>{{ fmtDate(role.start) }} to {{ fmtDate(role.end) }}
                </span>
                <span class="db-row__cell">
                  <span class="sr-only">Location: </span>{{ role.location }}
                </span>
              </div>
              <ul class="db-resume__bullets">
                <li v-for="(b, bi) in role.bullets" :key="bi">{{ b }}</li>
              </ul>
              <p class="db-resume__tech">{{ role.tech.join(", ") }}</p>
            </li>
          </ol>
        </section>

        <section class="db-resume__section" aria-labelledby="resume-skills">
          <DbBoard :rows="[{ text: 'Skills', id: 'resume-skills', as: 'h2', size: 'status' }]" :enter="false" />
          <dl class="db-resume__skills">
            <div v-for="g in r.skills" :key="g.group" class="db-resume__skill">
              <dt>{{ g.group }}</dt>
              <dd>{{ g.items.join(", ") }}</dd>
            </div>
          </dl>
        </section>

        <section class="db-resume__section" aria-labelledby="resume-education">
          <DbBoard :rows="[{ text: 'Education', id: 'resume-education', as: 'h2', size: 'status' }]" :enter="false" />
          <ul class="db-resume__list" role="list">
            <li v-for="(ed, i) in r.education" :key="i">
              <p class="db-resume__item">{{ ed.degree }}<span v-if="ed.field">, {{ ed.field }}</span></p>
              <p class="db-resume__where">{{ ed.school }}, {{ ed.location }}, {{ ed.year }}</p>
            </li>
          </ul>
        </section>

        <section v-if="r.certifications.length" class="db-resume__section" aria-labelledby="resume-certifications">
          <DbBoard :rows="[{ text: 'Certifications', id: 'resume-certifications', as: 'h2', size: 'status' }]" :enter="false" />
          <ul class="db-resume__list" role="list">
            <li v-for="(c, i) in r.certifications" :key="i">
              <p class="db-resume__item">{{ c.name }}<span v-if="c.code"> ({{ c.code }})</span></p>
              <p class="db-resume__where">Issued {{ fmtDate(c.issued) }}</p>
            </li>
          </ul>
        </section>
      </div>
    </article>
    <ResumePrintView />
  </div>
</template>
