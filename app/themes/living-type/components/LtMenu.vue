<script setup lang="ts">
import { ref, watch, onBeforeUnmount, nextTick } from "vue";
import LtModeToggle from "./LtModeToggle.vue";
import LtThemePicker from "./LtThemePicker.vue";
import { LT_NAV, isCurrent } from "../nav";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ (e: "close"): void }>();

const route = useRoute();
const panel = ref<HTMLElement | null>(null);
const panelId = useId();
// Right after a theme swap, while an async page view is still loading, Vue has not set the template
// ref yet (it waits for the pending Suspense), so fall back to the dialog's id.
const panelEl = () => panel.value ?? document.getElementById(panelId);
let previousFocus: HTMLElement | null = null;

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

function onKey(e: KeyboardEvent) {
  if (e.key === "Escape") {
    e.preventDefault();
    emit("close");
    return;
  }
  const dialog = panelEl();
  if (e.key !== "Tab" || !dialog) return;
  // Keep Tab inside the dialog: wrap at either end.
  const items = dialog.querySelectorAll<HTMLElement>(FOCUSABLE);
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last?.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first?.focus();
  }
}

// The menu is a narrow-screen layout; close it (releasing the scroll lock) once the full nav shows.
const wide = typeof window !== "undefined" ? window.matchMedia("(min-width: 768px)") : null;
function onWide(e: MediaQueryListEvent) {
  if (e.matches) emit("close");
}

function release() {
  document.documentElement.style.overflow = "";
  window.removeEventListener("keydown", onKey);
  wide?.removeEventListener("change", onWide);
}

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      previousFocus = document.activeElement as HTMLElement | null;
      document.documentElement.style.overflow = "hidden";
      window.addEventListener("keydown", onKey);
      wide?.addEventListener("change", onWide);
      await nextTick();
      panelEl()?.querySelector<HTMLElement>("a[href]")?.focus();
    } else {
      release();
      previousFocus?.focus?.();
    }
  },
);

// Close on any route change.
watch(() => route.fullPath, () => props.open && emit("close"));

onBeforeUnmount(release);
</script>

<template>
  <div v-if="open" :id="panelId" ref="panel" role="dialog" aria-modal="true" aria-label="Menu" class="lt-menu">
    <div class="lt-wrap lt-menu__top">
      <span class="lt-wordmark">David Miller</span>
      <button type="button" class="m-btn m-btn--secondary" @click="$emit('close')">Close</button>
    </div>
    <nav aria-label="Menu" class="lt-wrap lt-menu__nav">
      <NuxtLink
        v-for="item in LT_NAV"
        :key="item.to"
        :to="item.to"
        class="m-link lt-menu__link"
        :aria-current="isCurrent(route.path, item.to) ? 'page' : undefined"
        @click="$emit('close')"
      >{{ item.label }}</NuxtLink>
    </nav>
    <div class="lt-wrap lt-menu__tools">
      <LtThemePicker placement="up" />
      <LtModeToggle />
    </div>
  </div>
</template>
