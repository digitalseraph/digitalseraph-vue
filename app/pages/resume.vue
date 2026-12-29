<script setup lang="ts">
const profile = useProfile();

usePageSeo({
  title: "Résumé",
  description: () =>
    `The résumé of David Miller${profile.value ? `, ${profile.value.title}` : ""}: experience, skills, education and certifications.`,
  social: "Interactive résumé terminal. Type 'help' to see all commands.",
});
</script>

<template>
  <ThemedView name="resume" />
</template>
