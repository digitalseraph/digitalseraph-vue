<script setup lang="ts">
import { useMenuButton } from "~/composables/useMenuButton";
import { useThemePicker } from "~/composables/useThemePicker";
import type { ThemeId } from "~/themes/ids";

// Menu button pattern: https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/
const props = withDefaults(defineProps<{ placement?: "down" | "up" }>(), { placement: "down" });
const emit = defineEmits<{ picked: [] }>();
const { options, hasChoice, choose } = useThemePicker();
const { open, root, button, itemEls, openMenu, close, onButtonKey, onItemKey } = useMenuButton(
  () => options.value.length,
);

function onButtonClick() {
  if (open.value) close(false);
  else openMenu(0);
}

function pick(id: ThemeId | null) {
  choose(id);
  close(true);
  emit("picked");
}

function onOptionKey(e: KeyboardEvent, index: number, id: ThemeId | null) {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    pick(id);
  } else {
    onItemKey(e, index);
  }
}
</script>

<template>
  <div v-if="hasChoice" ref="root" class="db-picker">
    <button
      ref="button"
      type="button"
      class="m-btn m-btn--secondary"
      aria-haspopup="menu"
      :aria-expanded="open"
      @click="onButtonClick"
      @keydown="onButtonKey"
    >Theme</button>
    <ul
      v-if="open"
      role="menu"
      aria-label="Theme"
      class="db-picker__menu"
      :class="{ 'db-picker__menu--up': props.placement === 'up' }"
    >
      <li
        v-for="(option, i) in options"
        :key="option.id ?? 'site-default'"
        :ref="(el) => { if (el) itemEls[i] = el as HTMLElement; }"
        role="menuitemradio"
        tabindex="-1"
        :aria-checked="option.selected"
        class="db-picker__item"
        @click="pick(option.id)"
        @keydown="onOptionKey($event, i, option.id)"
      >
        <span class="db-picker__mark" aria-hidden="true">{{ option.selected ? "●" : "○" }}</span>
        {{ option.label }}
      </li>
    </ul>
  </div>
</template>
