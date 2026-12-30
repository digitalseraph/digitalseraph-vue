<script setup lang="ts">
const resume = useResume();
const facts = computed(() => {
  if (!resume.value) return [];
  const { header, experience, certifications } = resume.value;
  const first = experience.map((j) => j.start.slice(0, 4)).sort()[0];
  return [
    { label: "Now", value: experience.find((j) => j.end === "present")?.company },
    { label: "Certified", value: certifications[0]?.name.replace(/ Training$/, "") },
    { label: "Based in", value: header.location },
    { label: "Building software", value: first && `Since ${first}` },
  ].flatMap(({ label, value }) => (value ? [{ label, value }] : []));
});
</script>

<template>
  <dl v-if="facts.length" class="pf-strip">
    <div v-for="f in facts" :key="f.label"><dt>{{ f.label }}</dt><dd>{{ f.value }}</dd></div>
  </dl>
</template>

<style>
.pf-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(9rem, 100%), 1fr));
  gap: 1rem 2rem;
  margin: 0;
}
.pf-strip dt {
  color: var(--hw-muted);
  font-size: 0.9375rem;
}
.pf-strip dd {
  margin: 0;
  font-weight: 650;
  line-height: 1.35;
}
</style>
