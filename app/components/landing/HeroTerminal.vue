<script setup lang="ts">
import { ref, watch, onBeforeUnmount } from "vue";
import GridBackdrop from "~/components/primitives/GridBackdrop.vue";
import TerminalPrompt from "~/components/primitives/TerminalPrompt.vue";
import { useParallax } from "~/composables/useParallax";
import { useMotionStore } from "~/stores/motion";
import { useTyping } from "~/composables/useTyping";
import { storeToRefs } from "pinia";
import YearsCounter from "./YearsCounter.vue";
import { useScrollY } from "~/composables/useScrollY";

const scrollY = useScrollY();

const TAGLINE = "Full-Stack · Cloud · DevOps";
const profile = useProfile();
const subtitle = [profile.value?.title, profile.value?.company, "10+ years"].filter(Boolean).join(" · ");

const motion = useMotionStore();
const { reduced } = storeToRefs(motion);
const { transform: foregroundTransform } = useParallax({ speed: 1.2, reduced });

const promptRef = ref<InstanceType<typeof TerminalPrompt> | null>(null);
const nameVisible = ref(false);

// Letter arrays for staggered reveal
const davidLetters = ["d", "a", "v", "i", "d"];
const millerLetters = ["m", "i", "l", "l", "e", "r"];

// Glitch flicker state
const glitchLetters = ref<Record<string, string>>({});
let glitchTimers: ReturnType<typeof setTimeout>[] = [];
// Reveal-sequence timers: kept apart so a hover glitch reset cannot cancel them.
const sequenceTimers: ReturnType<typeof setTimeout>[] = [];

const GLITCH_CHARS = "@#$%&*+/\\=~?<>";

function randomGlitchChar() {
  return GLITCH_CHARS[Math.floor(Math.random() * GLITCH_CHARS.length)] ?? "?";
}

function glitchWord(letters: string[], prefix: string) {
  if (reduced.value) return;
  const perLetterMs = 45;
  const cycles = 4;
  letters.forEach((realChar, i) => {
    const key = `${prefix}-${i}`;
    for (let c = 0; c < cycles; c++) {
      const t = setTimeout(() => {
        glitchLetters.value = { ...glitchLetters.value, [key]: randomGlitchChar() };
      }, i * 25 + c * perLetterMs);
      glitchTimers.push(t);
    }
    const settle = setTimeout(() => {
      const { [key]: _settled, ...next } = glitchLetters.value;
      glitchLetters.value = next;
    }, i * 25 + cycles * perLetterMs);
    glitchTimers.push(settle);
  });
}

function triggerGlitch() {
  clearGlitchTimers();
  glitchWord(davidLetters, "d");
  glitchTimers.push(setTimeout(() => glitchWord(millerLetters, "m"), 100));
}

function clearGlitchTimers() {
  for (const t of glitchTimers) clearTimeout(t);
  glitchTimers = [];
}

onBeforeUnmount(() => {
  clearGlitchTimers();
  sequenceTimers.forEach(clearTimeout);
});

// When whoami finishes typing, wait then trigger the name reveal.
watch(
  () => promptRef.value?.done,
  (done) => {
    if (!done) return;
    if (reduced.value) {
      nameVisible.value = true;
      return;
    }
    sequenceTimers.push(setTimeout(() => { nameVisible.value = true; }, 150));
  }
);

const taglineTyping = useTyping({
  text: TAGLINE,
  speed: 14,
  reduced,
});

const subtitleTyping = useTyping({
  text: subtitle,
  speed: 9,
  reduced,
});

const subtitleRevealed = ref(false);

watch(nameVisible, (v) => {
  if (!v) return;
  if (reduced.value) {
    taglineTyping.displayed.value = TAGLINE;
    taglineTyping.done.value = true;
    subtitleTyping.displayed.value = subtitle;
    subtitleTyping.done.value = true;
    subtitleRevealed.value = true;
    return;
  }
  // The last letters of the name are still arriving, so the two read as one movement.
  sequenceTimers.push(setTimeout(() => { taglineTyping.start(); }, 450));
});

// Second line starts after first finishes
watch(() => taglineTyping.done.value, (d) => {
  if (d && !reduced.value) {
    sequenceTimers.push(setTimeout(() => { subtitleTyping.start(); }, 150));
  }
});

watch(() => subtitleTyping.done.value, (d) => {
  if (d) subtitleRevealed.value = true;
});
</script>

<template>
  <section class="relative min-h-[88vh] py-20 flex items-center overflow-hidden">
    <GridBackdrop :speed="0.1" />
    <div class="max-w-[1280px] mx-auto px-6 md:px-8 w-full relative z-10">
      <div class="font-mono text-mono text-[var(--text-dim)] mb-4 tracking-[0.2em] uppercase">
        ~/digitalseraph.com · online
      </div>
      <TerminalPrompt ref="promptRef" command="whoami" :speed="30" class="mb-2" />
      <div class="pl-4 border-l-2 border-[var(--accent)]">
        <h1
          :class="['hero-title text-[clamp(2.5rem,8vw,4.5rem)] font-display font-semibold tracking-[-0.04em] leading-[0.95] text-[var(--text)]', { 'is-revealed': nameVisible }]"
          aria-label="david miller"
          @mouseenter="triggerGlitch"
        >
          <span aria-hidden="true" class="hero-word">
            <span
              v-for="(ch, i) in davidLetters"
              :key="`d-${i}`"
              class="hero-letter"
              :style="{ '--i': i }"
            >{{ glitchLetters[`d-${i}`] ?? ch }}</span>
          </span>
          <span aria-hidden="true" class="hero-word hero-word--accent italic text-[var(--accent)]">
            <span
              v-for="(ch, i) in millerLetters"
              :key="`m-${i}`"
              class="hero-letter"
              :style="{ '--i': i + 5 }"
            >{{ glitchLetters[`m-${i}`] ?? ch }}</span>
          </span>
        </h1>
        <div class="mt-6 space-y-2" :style="{ transform: foregroundTransform }">
          <div class="font-mono text-mono text-[var(--text-muted)] tracking-[0.2em] uppercase min-h-[1.5em]">
            {{ taglineTyping.displayed }}<span v-if="!taglineTyping.done" class="inline-block w-[6px] h-[12px] align-[-1px] bg-[var(--accent)] cursor-blink" aria-hidden="true" />
          </div>
          <div class="font-mono text-mono text-[var(--text-dim)] min-h-[1.5em]">
            <template v-if="subtitleRevealed">
              <template v-if="profile">{{ profile.title }} · </template><template v-if="profile?.company"><NuxtLink to="/resume" class="hover:text-[var(--accent)] hover:underline underline-offset-4 transition-colors">{{ profile.company }}</NuxtLink> · </template><YearsCounter :to="10" />
            </template>
            <template v-else>
              <span>{{ subtitleTyping.displayed }}</span><span class="inline-block w-[6px] h-[12px] align-[-1px] bg-[var(--accent)] cursor-blink" aria-hidden="true" />
            </template>
          </div>
        </div>
      </div>
      <!-- There from the start: nobody has to wait for the typing to go on. -->
      <div class="mt-10 pl-4 space-y-6">
        <p class="flex items-baseline gap-2.5 text-[var(--text)]">
          <span class="shrink-0 w-2 h-2 rounded-full bg-[var(--accent)] translate-y-[-1px]" aria-hidden="true" />
          Open to senior and staff roles, remote or in Atlanta
        </p>
        <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
          <NuxtLink to="/resume" class="inline-flex items-center min-h-[44px] px-5 rounded-sm bg-[var(--accent)] text-[var(--canvas)] font-medium underline-offset-4 hover:underline">Read my résumé</NuxtLink>
          <NuxtLink to="/work" class="inline-flex items-center min-h-[44px] text-[var(--text)] underline underline-offset-4 decoration-[var(--text-dim)] hover:text-[var(--accent)] hover:decoration-[var(--accent)] transition-colors">See selected work</NuxtLink>
        </div>
      </div>
    </div>
    <div
      class="absolute bottom-8 left-1/2 -translate-x-1/2 font-mono text-mono text-[var(--text-dim)] tracking-[0.2em] uppercase pointer-events-none scroll-hint"
      :class="[
        subtitleRevealed ? 'opacity-100' : 'opacity-0',
        scrollY > 100 ? '!opacity-0' : '',
      ]"
    >
      <span class="inline-block scroll-arrow">↓</span> scroll
    </div>
  </section>
</template>

<style scoped>
.hero-word {
  display: inline-block;
  white-space: nowrap;
}
.hero-word + .hero-word {
  margin-left: 0.25em;
}
.hero-letter {
  display: inline-block;
  opacity: 0;
  transform: translateY(20px);
  transition:
    opacity 400ms cubic-bezier(0.2, 0.6, 0.2, 1),
    transform 400ms cubic-bezier(0.2, 0.6, 0.2, 1);
  transition-delay: calc(var(--i) * 60ms + 150ms);
}
.hero-title.is-revealed .hero-letter {
  opacity: 1;
  transform: translateY(0);
}
/* The accent word (miller) starts its stagger 200ms after david's last letter.
   david has 5 letters × 60ms = 300ms; miller's first letter is index 5, so
   its base delay is 5 * 60ms = 300ms, giving a natural continuation. Add a
   +200ms delay on the accent word to create the "lead in" pause. */
.hero-word--accent .hero-letter {
  transition-delay: calc(var(--i) * 60ms + 150ms + 200ms);
}

@media (prefers-reduced-motion: reduce) {
  .hero-letter {
    opacity: 1;
    transform: none;
    transition: none;
  }
}

@keyframes cursor-blink { 0%, 49% { opacity: 1; } 50%, 100% { opacity: 0; } }
.cursor-blink { animation: cursor-blink 1.1s infinite; }
@media (prefers-reduced-motion: reduce) {
  .cursor-blink { animation: none; opacity: 1; }
}

.scroll-hint {
  transition: opacity 400ms ease-out;
}
@keyframes scroll-bounce {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(6px); }
}
.scroll-arrow {
  animation: scroll-bounce 2s ease-in-out 2;
}
@media (prefers-reduced-motion: reduce) {
  .scroll-arrow { animation: none; }
}
</style>
