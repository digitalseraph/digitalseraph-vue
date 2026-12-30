<script setup lang="ts">
import BhBugs from "./BhBugs.vue";
import BhIssues from "./BhIssues.vue";
import { PAGE_BREAKAGES, type Breakage } from "../engine/bugs";
import { useBugs } from "../useBugs";
import type { MarkProps } from "~/themes/hands-on/mark";

defineProps<MarkProps>();
const field = ref<HTMLElement | null>(null);
// Whoever has fixed one page can read the others in peace.
const isClean = useState("bug-hunt-clean", () => false);
// A phone and the error page show no menu that could slide off.
const hasMenu = (): boolean => !!document.querySelector(".hw-nav")?.getClientRects().length;
const all = (): Breakage[] => PAGE_BREAKAGES.filter((b) => b.id !== "menu" || hasMenu());
const bugs = useBugs(field, () => (isClean.value ? [] : all()));
watch(bugs.open, (open) => (isClean.value = open === 0));

// The damage is outside this component, so <html> says what is broken and tokens.css does it.
watchEffect(() => {
  if (import.meta.client) document.documentElement.dataset.broken = [...bugs.broken.value].join(" ");
});
onBeforeUnmount(() => delete document.documentElement.dataset.broken);
</script>

<template>
  <div class="bh-mark">
    <div ref="field" class="bh-mark__field"><BhBugs :bugs="bugs" /></div>
    <BhIssues :bugs="bugs" heading-level="p" @deploy="bugs.release(all())" />
  </div>
</template>

<style>
.bh-mark {
  position: relative;
  padding-block: 4.5rem 1rem;
}
.bh-mark__field {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
/* Over the title too, so that the bugs do not hide behind the list. */
@media (min-width: 900px) {
  .hw-top .bh-mark__field {
    left: -100%;
  }
}
</style>
