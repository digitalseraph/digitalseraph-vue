<script setup lang="ts">
import HwHomeSections from "~/themes/hands-on/components/HwHomeSections.vue";
import LsCommitLog from "../components/LsCommitLog.vue";
import LsStage from "../components/LsStage.vue";
import { commitsOf, type Commit } from "../engine/commits";

const { enter } = useEntrance("live-system");
const resume = useResume();
const { projects } = useContentIndex();

const commits = computed(() => commitsOf(resume.value?.experience ?? [], projects.value.map((p) => p.slug)));
const picked = ref("");
const current = computed({ get: () => picked.value || (commits.value[0]?.hash ?? ""), set: (hash) => (picked.value = hash) });
const checkedOut = computed<Commit | undefined>(() => commits.value.find((c) => c.hash === current.value));

const textOf = (c: Commit): string => projects.value.find((p) => p.slug === c.work)?.summary ?? c.job.bullets[0] ?? "";

// The page takes the colour of the system that is checked out (tokens.css).
watchEffect(() => {
  if (import.meta.client && checkedOut.value) document.documentElement.dataset.tone = checkedOut.value.scene.tone;
});
onBeforeUnmount(() => delete document.documentElement.dataset.tone);
</script>

<template>
  <div>
    <section class="hw-wrap ls-home" aria-label="Introduction" :data-enter="enter || undefined">
      <div class="ls-home__text">
        <h1 v-if="resume" class="hw-page__title ls-home__name"><span class="m-line"><span>{{ resume.header.name }}</span></span></h1>
        <p class="ls-home__lead m-up" style="--d: 200">
          I build systems that keep working when parts of them don't. These are some, drawn simply. Check out a commit, then switch a server off.
        </p>
        <LsCommitLog v-if="commits.length" v-model="current" :commits="commits" :text-of="textOf" />
      </div>
      <LsStage v-if="checkedOut" :scene="checkedOut.scene" class="ls-home__stage" />
    </section>
    <HwHomeSections />
  </div>
</template>

<style>
.ls-home {
  display: grid;
  gap: 1.5rem clamp(1.5rem, 3vw, 3rem);
  padding-top: 1.5rem;
}
.ls-home__text {
  display: grid;
  gap: 1rem;
  align-content: start;
  min-width: 0;
}
.hw-shell .ls-home__name {
  font-size: clamp(3rem, 5.4vw, 5rem);
}
.ls-home__lead {
  margin: 0;
  font-size: var(--hw-step-1);
  line-height: 1.4;
}
.ls-home__stage {
  --ls-height: clamp(18rem, 78vw, 30rem);
}
/* On a phone the system comes first, then the log. */
@media (max-width: 999px) {
  .ls-home__text {
    display: contents;
  }
  .ls-home__stage {
    order: 1;
  }
  .ls-home .ls-log {
    order: 2;
  }
}
@media (min-width: 1000px) {
  .ls-home {
    grid-template-columns: minmax(24rem, 30rem) minmax(0, 1fr);
  }
  .ls-home__stage {
    --ls-height: auto;
    position: sticky;
    top: 5.5rem;
    height: min(calc(100svh - 7rem), 50rem);
  }
}
</style>
