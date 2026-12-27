<script setup lang="ts">
import { computed } from "vue";
import { layoutBoard } from "../boardTiles";

type Row = { text: string; id?: string; as: "h1" | "h2" | "p"; size: "name" | "title" | "status" };

const props = defineProps<{ rows: Row[]; enter: boolean }>();

const laid = computed(() => {
  const tiles = layoutBoard(props.rows.map((r) => r.text));
  return props.rows.map((row, i) => ({ ...row, words: tiles[i]!.words }));
});
</script>

<template>
  <div class="db-board" :data-enter="enter ? '' : undefined">
    <component :is="row.as" v-for="(row, r) in laid" :id="row.id" :key="r" class="db-board__row" :class="`db-board__row--${row.size}`">
      <span class="sr-only">{{ row.text }}</span>
      <span class="db-board__tiles" aria-hidden="true">
        <span v-for="(word, w) in row.words" :key="w" class="db-board__word">
          <span v-for="(tile, t) in word" :key="t" class="db-board__tile">
            <span class="db-board__glyph" :style="enter ? { '--d': tile.delayMs } : undefined">{{ tile.char }}</span>
          </span>
        </span>
      </span>
    </component>
  </div>
</template>

<style scoped>
.db-board {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
.db-board__row {
  margin: 0;
  font-family: var(--font-mono);
  line-height: 1.3;
  text-transform: uppercase;
}
.db-board__row--name {
  font-size: clamp(1.75rem, 6vw, 2.875rem);
  font-weight: 500;
  color: var(--text);
}
.db-board__row--title {
  font-size: clamp(1rem, 2.6vw, 1.25rem);
  color: var(--accent);
}
.db-board__row--status {
  font-size: clamp(0.8125rem, 2vw, 0.875rem);
  color: var(--text-muted);
}
/* A row wraps only between words; the gap between words is one tile. */
.db-board__tiles {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 0.82em;
}
.db-board__word {
  display: inline-flex;
  gap: 3px;
  white-space: nowrap;
}
.db-board__tile {
  position: relative;
  display: inline-block;
  width: 0.82em;
  overflow: hidden;
  border-radius: 3px;
  background: var(--db-tile);
  text-align: center;
}
/* The seam across the middle of each tile. */
.db-board__tile::after {
  content: "";
  position: absolute;
  inset: 50% 0 auto;
  height: 1px;
  background: var(--db-seam);
}
.db-board__glyph {
  display: block;
}

/* Each glyph drops in once. The end state equals the natural state, so fill mode is backwards. */
[data-enter] .db-board__glyph {
  animation: db-flip 220ms var(--ease-enter) backwards;
  animation-delay: calc(var(--d, 0) * 1ms);
}
@keyframes db-flip {
  from {
    transform: translateY(-100%);
  }
  to {
    transform: translateY(0);
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-enter] .db-board__glyph {
    animation: none;
  }
}
</style>
