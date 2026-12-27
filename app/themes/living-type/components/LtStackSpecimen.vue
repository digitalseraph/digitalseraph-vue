<script setup lang="ts">
interface SkillGroup {
  group: string;
  items: string[];
}

defineProps<{ groups: SkillGroup[] }>();

// The visitor sets the weight; nothing moves on its own, so reduced motion changes nothing here.
const DEFAULT_WEIGHT = 500;
const weight = ref(DEFAULT_WEIGHT);
const inputId = useId();
</script>

<template>
  <section id="stack" class="lt-section lt-specimen" aria-labelledby="stack-title" :style="{ '--lt-specimen-wght': weight }">
    <div class="lt-wrap">
      <div class="lt-section__head">
        <h2 id="stack-title" class="lt-section__title">The stack</h2>
        <div class="lt-specimen__control">
          <label :for="inputId" class="lt-specimen__label">Type weight</label>
          <input
            :id="inputId"
            v-model.number="weight"
            class="lt-specimen__range"
            type="range"
            min="200"
            max="800"
            step="1"
          >
          <output :for="inputId" class="lt-specimen__value">{{ weight }}</output>
        </div>
      </div>

      <div class="lt-specimen__groups">
        <div v-for="g in groups" :key="g.group" class="lt-specimen__group">
          <h3 class="lt-specimen__group-name">{{ g.group }}</h3>
          <ul class="lt-specimen__items" role="list">
            <li v-for="item in g.items" :key="item">{{ item }}</li>
          </ul>
        </div>
      </div>
    </div>
  </section>
</template>

<style>
:root[data-theme-name="living-type"] .lt-specimen__control {
  display: flex;
  align-items: center;
  gap: 1rem;
  color: var(--lt-muted);
}
:root[data-theme-name="living-type"] .lt-specimen__label {
  font-weight: 600;
  color: var(--lt-ink);
}
:root[data-theme-name="living-type"] .lt-specimen__range {
  width: 12rem;
  height: 44px;
  margin: 0;
  accent-color: var(--accent);
  cursor: pointer;
}
:root[data-theme-name="living-type"] .lt-specimen__range:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
:root[data-theme-name="living-type"] .lt-specimen__value {
  min-width: 3ch;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

:root[data-theme-name="living-type"] .lt-specimen__group {
  display: grid;
  grid-template-columns: 13rem minmax(0, 1fr);
  gap: 0.5rem 2.5rem;
  align-items: baseline;
  padding-block: 1.75rem;
  border-top: 1px solid var(--lt-line);
}
:root[data-theme-name="living-type"] .lt-specimen__group:last-child {
  border-bottom: 1px solid var(--lt-line);
}
:root[data-theme-name="living-type"] .lt-specimen__group-name {
  margin: 0;
  color: var(--lt-muted);
  font-size: var(--lt-step-0);
  font-weight: 600;
}
/* One flowing line per group; the weight comes from the slider, opsz follows the size. */
:root[data-theme-name="living-type"] .lt-specimen__items {
  display: flex;
  flex-wrap: wrap;
  gap: 0.1em 0.5em;
  margin: 0;
  padding: 0;
  list-style: none;
  color: var(--lt-ink);
  font-size: var(--lt-step-4);
  font-weight: var(--lt-specimen-wght, 500);
  font-optical-sizing: auto;
  letter-spacing: -0.025em;
  line-height: 1.15;
}
/* Commas in the muted ink keep the items apart without middle dots. */
:root[data-theme-name="living-type"] .lt-specimen__items li:not(:last-child)::after {
  content: ",";
  color: var(--lt-muted);
}

@media (max-width: 1023px) {
  :root[data-theme-name="living-type"] .lt-specimen__group {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 767px) {
  :root[data-theme-name="living-type"] .lt-specimen__control {
    width: 100%;
  }
  :root[data-theme-name="living-type"] .lt-specimen__range {
    flex: 1;
    width: auto;
    min-width: 0;
  }
}
</style>
