<script setup lang="ts">
import { ref } from "vue";
import ResumeTerminal from "~/components/resume/ResumeTerminal.vue";
import ResumePrintView from "~/components/resume/ResumePrintView.vue";

const isDocument = ref(false);

/** The browser's print window, where the page becomes a PDF. */
function saveAsPdf() {
  window.print();
}
</script>

<template>
  <div>
    <div class="print:hidden h-12 max-w-[1280px] mx-auto px-4 md:px-8 flex items-center justify-end gap-5 font-mono text-mono">
      <h1 v-if="!isDocument" class="sr-only">Résumé</h1>
      <button type="button" class="min-h-[24px] text-[var(--accent)] hover:underline underline-offset-4" @click="isDocument = !isDocument">
        {{ isDocument ? "Back to the terminal" : "Read as a document" }}
      </button>
      <button type="button" class="min-h-[24px] text-[var(--accent)] hover:underline underline-offset-4" @click="saveAsPdf">Save as PDF</button>
    </div>
    <!-- Hidden, not removed: its history is there again on the way back. -->
    <ResumeTerminal class="print:hidden" :hidden="isDocument" />
    <ResumePrintView :on-screen="isDocument" />
  </div>
</template>
