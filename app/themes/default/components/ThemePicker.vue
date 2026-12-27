<script setup lang="ts">
import { ref, nextTick, onBeforeUnmount } from "vue";
import { useThemePicker } from "~/composables/useThemePicker";
import type { ThemeId } from "~/themes/ids";

// Menu button pattern: https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/
const props = withDefaults(defineProps<{ placement?: "down" | "up" }>(), { placement: "down" });
const { options, choose } = useThemePicker();

const open = ref(false);
const root = ref<HTMLElement | null>(null);
const button = ref<HTMLButtonElement | null>(null);
const itemEls = ref<HTMLElement[]>([]);

function focusItem(index: number) {
  const count = options.value.length;
  itemEls.value[(index + count) % count]?.focus();
}

function onDocPointer(e: Event) {
  if (root.value && !root.value.contains(e.target as Node)) close(false);
}

async function openMenu(focusIndex = 0) {
  open.value = true;
  document.addEventListener("pointerdown", onDocPointer);
  await nextTick();
  focusItem(focusIndex);
}

function close(returnFocus: boolean) {
  open.value = false;
  document.removeEventListener("pointerdown", onDocPointer);
  if (returnFocus) button.value?.focus();
}

function onButtonKey(e: KeyboardEvent) {
  if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    openMenu(0);
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    openMenu(options.value.length - 1);
  }
}

function onButtonClick() {
  if (open.value) close(false);
  else openMenu(0);
}

function pick(id: ThemeId | null) {
  choose(id);
  close(true);
}

function onItemKey(e: KeyboardEvent, index: number, id: ThemeId | null) {
  const moves: Record<string, number> = {
    ArrowDown: index + 1,
    ArrowUp: index - 1,
    Home: 0,
    End: options.value.length - 1,
  };
  if (e.key in moves) {
    e.preventDefault();
    focusItem(moves[e.key]!);
  } else if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    pick(id);
  } else if (e.key === "Escape") {
    e.preventDefault();
    // Keep the mobile nav dialog's window-level Escape handler from also closing it.
    e.stopPropagation();
    close(true);
  } else if (e.key === "Tab") {
    close(false);
  }
}

onBeforeUnmount(() => document.removeEventListener("pointerdown", onDocPointer));
</script>

<template>
  <div ref="root" class="theme-picker relative">
    <button
      ref="button"
      type="button"
      class="theme-picker__button"
      aria-haspopup="menu"
      aria-label="Theme"
      :aria-expanded="open"
      @click="onButtonClick"
      @keydown="onButtonKey"
    >
      <span aria-hidden="true">◐</span>
    </button>
    <ul
      v-if="open"
      role="menu"
      aria-label="Theme"
      class="theme-picker__menu"
      :class="{ 'theme-picker__menu--up': props.placement === 'up' }"
    >
      <li
        v-for="(option, i) in options"
        :key="option.id ?? 'site-default'"
        :ref="(el) => { if (el) itemEls[i] = el as HTMLElement; }"
        role="menuitemradio"
        tabindex="-1"
        :aria-checked="option.selected"
        class="theme-picker__item"
        @click="pick(option.id)"
        @keydown="onItemKey($event, i, option.id)"
      >
        <span class="theme-picker__mark" aria-hidden="true">{{ option.selected ? "●" : "○" }}</span>
        {{ option.label }}
      </li>
    </ul>
  </div>
</template>

<style scoped>
/* Hover 150ms in / 120ms out, press 90ms; focus ring has no transition.
   :active comes after :hover so the press timing wins. */
.theme-picker__button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  min-height: 24px;
  padding: 0 0.25rem;
  color: var(--text-dim);
  transition: color 120ms ease-out, transform 120ms ease-out;
}
.theme-picker__menu {
  position: absolute;
  right: 0;
  top: calc(100% + 0.5rem);
  z-index: 50;
  min-width: 13rem;
  padding: 0.25rem;
  border: 1px solid var(--line);
  border-radius: 0.375rem;
  background: var(--canvas-raised);
  box-shadow: 0 8px 24px -12px var(--line);
}
.theme-picker__menu--up {
  top: auto;
  bottom: calc(100% + 0.5rem);
}
.theme-picker__item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 24px;
  padding: 0.375rem 0.5rem;
  border-radius: 0.25rem;
  color: var(--text-muted);
  cursor: pointer;
  transition: color 120ms ease-out, background-color 120ms ease-out, transform 120ms ease-out;
}
.theme-picker__item[aria-checked="true"] {
  color: var(--accent);
}
.theme-picker__mark {
  color: var(--text-dim);
}
@media (hover: hover) {
  .theme-picker__button:hover {
    color: var(--accent);
    transition-duration: 150ms;
  }
  .theme-picker__item:hover {
    color: var(--text);
    background: var(--canvas);
    transition-duration: 150ms;
  }
}
.theme-picker__button:active,
.theme-picker__item:active {
  transform: translateY(1px) scale(0.985);
  transition-duration: 90ms;
}
.theme-picker__button:focus-visible,
.theme-picker__item:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
  transition: none;
}
@media (prefers-reduced-motion: reduce) {
  .theme-picker__button,
  .theme-picker__item,
  .theme-picker__button:hover,
  .theme-picker__item:hover,
  .theme-picker__button:active,
  .theme-picker__item:active,
  .theme-picker__button:focus-visible,
  .theme-picker__item:focus-visible {
    transition: none;
    transform: none;
  }
}
</style>
