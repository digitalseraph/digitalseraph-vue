<script setup lang="ts">
import { ref, computed, watch, nextTick } from "vue";
import { useRouter } from "vue-router";
import { useThemePicker } from "~/composables/useThemePicker";
import type { ThemeId } from "~/themes/ids";

const props = defineProps<{ open: boolean }>();
const emit = defineEmits<{ (e: "close"): void }>();

const router = useRouter();
const query = ref("");
const selected = ref(0);
const inputEl = ref<HTMLInputElement | null>(null);
const listId = useId();
const optionId = (index: number) => `${listId}-${index}`;
let opener: HTMLElement | null = null;

interface Entry {
  label: string;
  kind: "page" | "project" | "post" | "action";
  path?: string;
  // Set on theme actions; null means "use site default".
  themeId?: ThemeId | null;
}

const pageEntries: Entry[] = [
  { label: "home", path: "/", kind: "page" },
  { label: "about", path: "/about", kind: "page" },
  { label: "work", path: "/work", kind: "page" },
  { label: "resume", path: "/resume", kind: "page" },
  { label: "writing", path: "/writing", kind: "page" },
  { label: "contact", path: "/contact", kind: "page" },
];

const { projects, posts } = useContentIndex();

const projectEntries = computed<Entry[]>(() =>
  projects.value.map((p) => ({ label: p.title, path: `/work/${p.slug}`, kind: "project" }))
);
const postEntries = computed<Entry[]>(() =>
  posts.value.map((p) => ({ label: p.title, path: `/writing/${p.slug}`, kind: "post" }))
);

const { options: themeOptions, hasChoice, choose } = useThemePicker();

const themeEntries = computed<Entry[]>(() =>
  (hasChoice.value ? themeOptions.value : []).map((o) => ({
    label: `theme: ${o.label.toLowerCase()}`,
    kind: "action",
    themeId: o.id,
  }))
);

const all = computed<Entry[]>(() => [
  ...pageEntries,
  ...themeEntries.value,
  ...projectEntries.value,
  ...postEntries.value,
]);

const filtered = computed<Entry[]>(() => {
  const q = query.value.trim().toLowerCase();
  if (!q) return all.value;
  return all.value.filter((e) =>
    e.label.toLowerCase().includes(q) || (e.path ?? "").toLowerCase().includes(q)
  );
});

watch(
  () => props.open,
  async (v) => {
    if (v) {
      opener = document.activeElement as HTMLElement | null;
      query.value = "";
      selected.value = 0;
      await nextTick();
      inputEl.value?.focus();
    } else {
      opener?.focus({ preventScroll: true });
    }
  }
);

// What is typed asks for the best match, not for the row that was selected.
watch(query, () => { selected.value = 0; });

watch(filtered, () => {
  const len = filtered.value.length;
  if (len === 0) {
    selected.value = 0;
  } else if (selected.value >= len) {
    selected.value = Math.max(0, len - 1);
  }
});

// The arrow keys reach entries that are out of view.
watch(selected, async (index) => {
  await nextTick();
  document.getElementById(optionId(index))?.scrollIntoView({ block: "nearest" });
});

/** Only the field handles keys, so a click on anything else must not take the focus from it. */
function keepFocus(e: MouseEvent) {
  if (e.target !== inputEl.value) e.preventDefault();
}

/** The list also moves under a resting mouse, when the arrow keys scroll it. That is no choice. */
function onMouseMove(e: MouseEvent, index: number) {
  if (e.movementX || e.movementY) selected.value = index;
}

function onKey(e: KeyboardEvent) {
  // The keys belong to the input method while it composes a character.
  if (e.isComposing) return;
  // The field is the only thing to focus in here, so Tab has nowhere to go.
  if (e.key === "Tab") {
    e.preventDefault();
    return;
  }
  const len = filtered.value.length;
  if (e.key === "Escape") {
    e.preventDefault();
    emit("close");
    return;
  }
  if (len === 0) return;
  if (e.key === "ArrowDown") {
    e.preventDefault();
    selected.value = (selected.value + 1) % len;
    return;
  }
  if (e.key === "ArrowUp") {
    e.preventDefault();
    selected.value = (selected.value - 1 + len) % len;
    return;
  }
  if (e.key === "Enter") {
    e.preventDefault();
    const target = filtered.value[selected.value];
    if (target) run(target);
  }
}

function run(entry: Entry) {
  if (entry.kind === "action") choose(entry.themeId ?? null);
  else if (entry.path) router.push(entry.path);
  emit("close");
}

const kindStyle: Record<Entry["kind"], string> = {
  page: "text-[var(--text-dim)]",
  project: "text-[var(--accent)]",
  post: "text-[var(--accent)]",
  action: "text-[var(--text-dim)]",
};

const kindLabel: Record<Entry["kind"], string> = {
  page: "page",
  project: "project",
  post: "post",
  action: "action",
};
</script>

<template>
  <Transition
    enter-active-class="transition-opacity duration-150"
    enter-from-class="opacity-0"
    enter-to-class="opacity-100"
    leave-active-class="transition-opacity duration-150"
    leave-from-class="opacity-100"
    leave-to-class="opacity-0"
  >
    <div
      v-if="open"
      class="fixed inset-0 z-50 bg-[color-mix(in_oklab,var(--canvas)_75%,transparent)] backdrop-blur flex items-start justify-center pt-24 px-6"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      @click.self="emit('close')"
    >
      <div
        class="w-full max-w-xl rounded-md border border-[var(--line)] bg-[var(--canvas-raised)] shadow-2xl overflow-hidden font-mono"
        @mousedown="keepFocus"
      >
        <div class="flex items-center gap-2 px-4 py-3 border-b border-[var(--line)] text-mono">
          <span class="text-[var(--accent)] select-none">$</span>
          <input
            ref="inputEl"
            v-model="query"
            type="text"
            autocomplete="off"
            spellcheck="false"
            class="flex-1 bg-transparent outline-none text-[var(--text)] caret-transparent"
            role="combobox"
            aria-autocomplete="list"
            :aria-expanded="filtered.length > 0"
            :aria-controls="listId"
            :aria-activedescendant="filtered.length > 0 ? optionId(selected) : undefined"
            aria-label="Search pages, projects, posts and themes"
            placeholder="search…"
            @keydown="onKey"
          >
          <span class="inline-block w-[7px] h-[14px] bg-[var(--accent)] cursor-blink align-[-2px]" aria-hidden="true" />
        </div>

        <p class="sr-only" role="status">{{ filtered.length }} {{ filtered.length === 1 ? "result" : "results" }}</p>
        <ul :id="listId" :hidden="filtered.length === 0" class="max-h-[60vh] overflow-y-auto py-2" role="listbox" aria-label="Results">
          <li
            v-for="(entry, i) in filtered"
            :id="optionId(i)"
            :key="entry.path ?? entry.label"
            role="option"
            :aria-selected="i === selected"
            :class="[
              'flex items-center gap-3 px-4 py-2 cursor-pointer transition-colors',
              i === selected ? 'bg-[var(--canvas)]' : 'hover:bg-[var(--canvas)]',
            ]"
            @mousemove="onMouseMove($event, i)"
            @click="run(entry)"
          >
            <span class="w-3 text-[var(--accent)]" aria-hidden="true">{{ i === selected ? "❯" : "" }}</span>
            <span class="text-mono text-[var(--text)]">{{ entry.label }}</span>
            <span class="ml-auto text-mono tracking-[0.2em] uppercase" :class="kindStyle[entry.kind]">{{ kindLabel[entry.kind] }}</span>
          </li>
        </ul>
        <div v-if="filtered.length === 0" class="px-4 py-6 text-center text-[var(--text-dim)] text-mono">
          no results for "{{ query }}"
        </div>

        <div class="px-4 py-2 border-t border-[var(--line)] text-mono text-[var(--text-dim)] flex items-center justify-between">
          <span>
            <kbd class="px-1 border border-[var(--line)] rounded-sm">↑↓</kbd> navigate ·
            <kbd class="px-1 border border-[var(--line)] rounded-sm">↵</kbd> open
          </span>
          <span><kbd class="px-1 border border-[var(--line)] rounded-sm">esc</kbd> close</span>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
@keyframes cursor-blink { 0%, 49% { opacity: 1; } 50%, 100% { opacity: 0; } }
.cursor-blink { animation: cursor-blink 1.1s infinite; }
</style>
