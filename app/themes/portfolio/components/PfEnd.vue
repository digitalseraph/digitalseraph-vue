<script setup lang="ts">
import PfEmail from "./PfEmail.vue";
</script>

<template>
  <section id="contact" class="pf-end pf-on-deep" aria-labelledby="contact-title">
    <div class="hw-wrap pf-end__row">
      <h2 id="contact-title" class="pf-h2">Tell me what needs to be rebuilt</h2>
      <div><PfEmail /></div>
    </div>
  </section>
</template>

<style>
.pf-end {
  margin-top: clamp(3rem, 6vw, 5rem);
}
.pf-end__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1.5rem;
  padding-block: clamp(2.5rem, 5vw, 4.5rem);
}
.pf-end .pf-h2 {
  margin: 0;
}
</style>
