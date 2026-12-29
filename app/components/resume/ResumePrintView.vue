<script setup lang="ts">
import { fmtDatePrint } from "~/utils/resumeDate";

/** Shown on the page too, not only on paper. */
defineProps<{ onScreen?: boolean }>();

const resume = useResume();
const r = computed(() => resume.value);

function formatToday(): string {
  return new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

// Seeded from the payload so hydration matches the build; refreshed once mounted.
const today = useState("build-print-date", formatToday);
onMounted(() => { today.value = formatToday(); });
</script>

<template>
  <div v-if="r" class="print-view" :class="{ 'is-on-screen': onScreen }">
    <header class="doc-header">
      <h1>{{ r.header.name }}</h1>
      <p class="title">{{ r.header.title }}<span v-if="r.header.subtitle"> · {{ r.header.subtitle }}</span></p>
      <p class="contact">
        {{ r.header.location }} · <a :href="`mailto:${r.header.email}`">{{ r.header.email }}</a> ·
        <a :href="`https://github.com/${r.header.github}`">github.com/{{ r.header.github }}</a> ·
        <a :href="`https://linkedin.com/in/${r.header.linkedin}`">linkedin.com/in/{{ r.header.linkedin }}</a>
      </p>
    </header>

    <section class="summary">
      <h2>Professional Summary</h2>
      <p>{{ r.summary }}</p>
    </section>

    <section class="skills">
      <h2>Technical Skills</h2>
      <div v-for="group in r.skills" :key="group.group" class="skill-line">
        <strong>{{ group.group }}:</strong> {{ group.items.join(", ") }}
      </div>
    </section>

    <section class="experience">
      <h2>Work Experience</h2>
      <div v-for="(role, i) in r.experience" :key="i" class="role">
        <div class="role-header">
          <h3>{{ role.role }}</h3>
          <span class="dates">{{ fmtDatePrint(role.start) }} – {{ fmtDatePrint(role.end) }}</span>
        </div>
        <div class="role-meta"><em>{{ role.company }} — {{ role.location }}</em></div>
        <ul>
          <li v-for="(b, bi) in role.bullets" :key="bi">{{ b }}</li>
        </ul>
        <div class="tech"><em>Tech: {{ role.tech.join(", ") }}</em></div>
      </div>
    </section>

    <section class="education">
      <h2>Education</h2>
      <div v-for="(ed, i) in r.education" :key="i">
        <strong>{{ ed.degree }}<span v-if="ed.field"> — {{ ed.field }}</span></strong>
        <div>{{ ed.school }}, {{ ed.location }} · {{ ed.year }}</div>
      </div>
    </section>

    <section v-if="r.certifications.length" class="certifications">
      <h2>Certifications</h2>
      <div v-for="(c, i) in r.certifications" :key="i">
        {{ c.name }}<span v-if="c.code"> — {{ c.code }}</span> · Issued {{ fmtDatePrint(c.issued) }}
      </div>
    </section>

    <footer class="doc-footer">digitalseraph.com · generated {{ today }}</footer>
  </div>
</template>

<style scoped>
/* A sheet of paper. Its sizes are in --pt, so that the same sheet is readable on a screen. */
.print-view {
  --pt: 1pt;
  display: none;
  color: var(--print-ink);
  background: var(--print-paper);
  font-family: Georgia, "Times New Roman", serif;
  font-size: calc(9.5 * var(--pt));
  line-height: 1.35;
}
.print-view h1 {
  font-size: calc(22 * var(--pt));
  font-weight: 700;
  margin: 0 0 calc(2 * var(--pt));
  letter-spacing: -0.01em;
}
.print-view h2 {
  font-size: calc(11 * var(--pt));
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  border-bottom: 1px solid var(--print-ink);
  margin: calc(10 * var(--pt)) 0 calc(4 * var(--pt));
  padding-bottom: calc(1 * var(--pt));
}
.print-view h3 { margin: 0; font-size: inherit; font-weight: 700; }
/* The addresses are written out, so paper needs neither an underline nor the address again (tokens.css). */
.print-view a { color: inherit; text-decoration: underline; text-underline-offset: 0.15em; }
@media print {
  .print-view a { text-decoration: none !important; }
  .print-view a::after { content: none !important; }
}
.doc-header { margin-bottom: calc(8 * var(--pt)); }
.doc-header .title { margin: 0 0 calc(2 * var(--pt)); font-style: italic; font-size: calc(10 * var(--pt)); }
.doc-header .contact { margin: 0; font-size: calc(8.5 * var(--pt)); }
.skill-line { margin-bottom: calc(2 * var(--pt)); }
.role { margin-bottom: calc(6 * var(--pt)); break-inside: avoid; }
.role-header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; column-gap: 1em; }
.role-header .dates { font-style: italic; font-size: calc(9 * var(--pt)); }
.role-meta { margin-bottom: calc(2 * var(--pt)); font-size: calc(9 * var(--pt)); }
.role ul { list-style: disc; margin: calc(2 * var(--pt)) 0; padding-left: calc(14 * var(--pt)); }
.role li { margin-bottom: calc(1 * var(--pt)); }
.tech { margin-top: calc(2 * var(--pt)); font-size: calc(8.5 * var(--pt)); color: var(--print-muted); }
.doc-footer { margin-top: calc(16 * var(--pt)); font-size: calc(8 * var(--pt)); color: var(--print-faint); text-align: center; }

.print-view.is-on-screen {
  /* 1.7px, but it follows the visitor's own text size. */
  --pt: 0.10625rem;
  display: block;
  max-width: 52rem;
  margin: 1rem auto 4rem;
  padding: clamp(1.25rem, 5vw, 3.5rem);
  border-radius: 6px;
}
@media print {
  .print-view,
  .print-view.is-on-screen {
    --pt: 1pt;
    display: block;
    max-width: none;
    margin: 0;
    padding: 0;
  }
}

@page { size: letter; margin: 0.6in; }
</style>
