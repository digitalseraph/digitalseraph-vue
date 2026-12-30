<script setup lang="ts">
import HwModeToggle from "~/themes/hands-on/components/HwModeToggle.vue";
import HwThemePicker from "~/themes/hands-on/components/HwThemePicker.vue";
import { HW_NAV } from "~/themes/hands-on/nav";
import PfEmail from "~/themes/portfolio/components/PfEmail.vue";
import PfPhoto from "~/themes/portfolio/components/PfPhoto.vue";
import { isCurrentPath } from "~/utils/isCurrentPath";

const route = useRoute();
const resume = useResume();
</script>

<template>
  <!-- On a narrow screen it opens the home page and is not on the others. About shows the same photo itself. -->
  <aside aria-label="Profile" class="pr-side pf-on-deep" :class="{ 'is-home': route.path === '/' }">
    <PfPhoto v-if="!isCurrentPath(route.path, '/about')" is-lazy />
    <div class="pr-side__text">
      <NuxtLink to="/" class="pr-side__name m-link">{{ resume?.header.name ?? "David Miller" }}</NuxtLink>
      <p v-if="resume">{{ resume.header.title }}</p>
      <nav aria-label="Primary" class="pr-side__nav">
        <NuxtLink v-for="item in HW_NAV" :key="item.to" :to="item.to" class="m-link" :aria-current="isCurrentPath(route.path, item.to) ? 'page' : undefined">{{ item.label }}</NuxtLink>
      </nav>
      <PfEmail />
      <div class="pr-side__tools">
        <HwThemePicker placement="up" />
        <HwModeToggle />
      </div>
    </div>
  </aside>
</template>

<style>
.pr-side {
  display: none;
}
.pr-side.is-home {
  display: block;
}
.pr-side .pf-photo {
  height: min(72vw, 26rem);
}
.pr-side__text {
  display: grid;
  gap: 0.35rem;
  padding: 1.25rem 1.5rem 1.5rem;
}
.pr-side__name {
  justify-self: start;
  font-size: 1.875rem;
  font-weight: var(--hw-title-weight);
  letter-spacing: -0.035em;
  line-height: 1.35;
}
.pr-side p {
  margin: 0 0 0.75rem;
}
.pr-side__nav,
.pr-side__tools {
  display: none;
}
@media (min-width: 1024px) {
  .pr-side,
  .pr-side.is-home {
    position: sticky;
    top: 0;
    z-index: 20;
    display: flex;
    flex-direction: column;
    height: 100vh;
    height: 100svh;
    min-height: 30rem;
  }
  .pr-side .pf-photo {
    position: relative;
    flex: 1 1 0;
    min-height: 0;
  }
  .pr-side .pf-photo img {
    position: absolute;
    inset: 0;
  }
  .pr-side__text {
    padding-inline: 1.75rem;
  }
  .pr-side__nav {
    display: grid;
    grid-template-columns: repeat(3, auto);
    justify-content: space-between;
    gap: 0 1rem;
    margin-bottom: 0.75rem;
  }
  .pr-side__nav a {
    display: inline-flex;
    align-items: center;
    justify-self: start;
    min-height: 44px;
    font-weight: 600;
  }
  .pr-side__nav [aria-current="page"] {
    background-size: 100% 2px;
    background-position: left calc(50% + 0.8em);
  }
  .pr-side__tools {
    display: flex;
    justify-content: space-between;
    margin-top: 0.4rem;
  }
}
/* Too low for the whole panel: it scrolls with the page. */
@media (min-width: 1024px) and (max-height: 30rem) {
  .pr-side,
  .pr-side.is-home {
    position: static;
  }
}
@media print {
  .hw-shell .pr-side {
    display: none !important;
  }
}
</style>
