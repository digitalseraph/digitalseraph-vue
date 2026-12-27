<script setup lang="ts">
import ResumeTerminal from "~/components/resume/ResumeTerminal.vue";
import ResumePrintView from "~/components/resume/ResumePrintView.vue";
</script>

<template>
  <div>
    <ResumeTerminal class="print:hidden" />
    <ResumePrintView />
  </div>
</template>
