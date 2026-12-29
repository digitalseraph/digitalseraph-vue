<script setup lang="ts">
import type { AboutItem } from "#shared/types/content";

defineProps<{ about?: AboutItem | null }>();

const profile = useProfile();
</script>

<template>
  <section class="max-w-[1280px] mx-auto px-8 py-24">
    <div class="font-mono text-mono text-[var(--accent)] mb-2 tracking-[0.2em] uppercase">$ cat about.md</div>
    <h1 class="text-display-l font-display font-semibold tracking-[-0.03em] mb-12">about</h1>

    <div class="grid lg:grid-cols-[1fr_300px] gap-12">
      <article class="prose prose-invert min-w-0 max-w-[70ch]">
        <ContentBody v-if="about" :value="about" />
      </article>

      <aside class="space-y-8 lg:sticky lg:top-20 lg:self-start">
        <div v-if="about?.portrait?.src">
          <div class="font-mono text-mono text-[var(--accent)] tracking-[0.2em] uppercase mb-3">$ cat portrait.webp</div>
          <div class="about-portrait-frame rounded-md border border-[var(--accent)] overflow-hidden max-w-[280px] lg:max-w-none">
            <img
              class="about-portrait"
              :src="about.portrait.src"
              :alt="about.portrait.alt"
              width="800"
              height="1000"
              decoding="async"
            >
          </div>
        </div>

        <div class="rounded-md border border-[var(--accent)] bg-[var(--canvas-raised)] p-4 font-mono text-mono">
          <div class="text-[var(--accent)] tracking-[0.2em] uppercase mb-3">$ cat now.md</div>
          <dl class="space-y-2">
            <div v-if="profile">
              <dt class="text-[var(--text-muted)]">currently</dt>
              <dd class="text-[var(--text)]">{{ profile.title }}<template v-if="profile.company"> at {{ profile.company }}</template></dd>
            </div>
            <div>
              <dt class="text-[var(--text-muted)]">learning</dt>
              <dd class="text-[var(--text)]">Next.js 15, AI-augmented development workflows</dd>
            </div>
            <div>
              <dt class="text-[var(--text-muted)]">available for</dt>
              <dd class="text-[var(--text)]">senior/staff IC roles · full-time or contract · remote or Atlanta metro</dd>
            </div>
          </dl>
        </div>

        <div>
          <div class="font-mono text-mono text-[var(--text-dim)] tracking-[0.2em] uppercase mb-3">$ status</div>
          <div class="font-mono text-mono-l text-[var(--accent)]">Currently exploring roles</div>
        </div>

        <div>
          <div class="font-mono text-mono text-[var(--text-dim)] tracking-[0.2em] uppercase mb-3">$ whoami --brief</div>
          <dl class="space-y-2 font-mono text-mono">
            <div v-if="profile" class="flex gap-3">
              <dt class="text-[var(--text-dim)] min-w-[80px]">role</dt>
              <dd class="text-[var(--text)]">{{ profile.title }}</dd>
            </div>
            <div v-if="profile?.company" class="flex gap-3">
              <dt class="text-[var(--text-dim)] min-w-[80px]">company</dt>
              <dd class="text-[var(--text)]">{{ profile.company }}</dd>
            </div>
            <div v-if="profile" class="flex gap-3">
              <dt class="text-[var(--text-dim)] min-w-[80px]">location</dt>
              <dd class="text-[var(--text)]">{{ profile.location }}</dd>
            </div>
            <div class="flex gap-3">
              <dt class="text-[var(--text-dim)] min-w-[80px]">years</dt>
              <dd class="text-[var(--text)]">10+</dd>
            </div>
            <div class="flex gap-3">
              <dt class="text-[var(--text-dim)] min-w-[80px]">timezone</dt>
              <dd class="text-[var(--text)]">EST · UTC-5</dd>
            </div>
          </dl>
        </div>

        <div>
          <div class="font-mono text-mono text-[var(--text-dim)] tracking-[0.2em] uppercase mb-3">$ ls skills/ --top</div>
          <div class="flex flex-wrap gap-1.5">
            <span
v-for="s in ['Vue 3','TypeScript','PHP/Laravel','AWS','GKE','Docker','Kubernetes','Node.js']" :key="s"
              class="inline-block px-2 py-0.5 rounded-full border border-[var(--line)] text-[var(--text)] text-xs font-mono">{{ s }}</span>
          </div>
        </div>

        <div>
          <div class="font-mono text-mono text-[var(--text-dim)] tracking-[0.2em] uppercase mb-3">$ cat certs/</div>
          <div class="font-mono text-mono text-[var(--text-muted)]">HIPAA Security &amp; Privacy (H109)</div>
        </div>

        <div>
          <div class="font-mono text-mono text-[var(--text-dim)] tracking-[0.2em] uppercase mb-3">$ jump</div>
          <div class="flex flex-col font-mono text-mono">
            <NuxtLink to="/resume" class="block py-1.5 min-h-[24px] text-[var(--accent)] hover:underline underline-offset-4">→ interactive résumé</NuxtLink>
            <NuxtLink to="/work" class="block py-1.5 min-h-[24px] text-[var(--accent)] hover:underline underline-offset-4">→ selected work</NuxtLink>
            <NuxtLink to="/contact" class="block py-1.5 min-h-[24px] text-[var(--accent)] hover:underline underline-offset-4">→ get in touch</NuxtLink>
          </div>
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.about-portrait {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 4 / 5;
  object-fit: cover;
}

/* Printed top to bottom in line-sized steps, like terminal output. */
@media (prefers-reduced-motion: no-preference) {
  .about-portrait {
    animation: about-portrait-print 900ms steps(12, end) both;
  }
}

@keyframes about-portrait-print {
  from { clip-path: inset(0 0 100% 0); }
  to { clip-path: inset(0); }
}
</style>
