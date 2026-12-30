<script setup lang="ts">
import HwHomeSections from "~/themes/hands-on/components/HwHomeSections.vue";
import QrBoard from "../components/QrBoard.vue";

const { enter } = useEntrance("query");
const resume = useResume();
</script>

<template>
  <div>
    <section class="hw-wrap qr-home" aria-label="Introduction" :data-enter="enter || undefined">
      <div class="qr-home__head">
        <h1 v-if="resume" class="qr-home__name"><span class="m-line"><span>{{ resume.header.name }}</span></span></h1>
        <p class="qr-home__lead m-up" style="--d: 200">
          {{ resume ? `${resume.header.title}. ` : "" }}This is my career as a table. Change the query, or press a tile to see everywhere I used it.
        </p>
      </div>
      <QrBoard v-if="resume" />
    </section>
    <HwHomeSections />
  </div>
</template>

<style>
.qr-home {
  padding-top: clamp(1.25rem, 2.5vw, 2rem);
}
.qr-home__head {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 1rem 2.5rem;
  margin-bottom: 1.25rem;
}
.qr-home__name {
  margin: 0;
  font-size: clamp(3.25rem, 7.4vw, 7rem);
  font-weight: 800;
  letter-spacing: -0.06em;
  line-height: 0.86;
}
.qr-home__lead {
  max-width: 27rem;
  margin: 0;
  color: var(--hw-muted);
  font-size: var(--hw-step-1);
  line-height: 1.4;
}
</style>
