<script setup lang="ts">
import { ref, watch, onMounted, onBeforeUnmount, nextTick } from "vue";
import { storeToRefs } from "pinia";
import { useRouter } from "vue-router";
import { useMotionStore } from "~/stores/motion";
import { useThemeStore } from "~/stores/theme";
import { useRandomUsername } from "~/composables/useRandomUsername";
import type { ThemeId } from "~/themes/ids";
import {
  parseInput,
  dispatchCommand,
  type OutputEntry,
  type DispatchContext,
} from "~/utils/resumeDispatcher";
import ResumeBuffer from "./ResumeBuffer.vue";
import ResumeEntry from "./ResumeEntry.vue";
import ResumePrompt from "./ResumePrompt.vue";
import ResumeSidebar from "./ResumeSidebar.vue";

const resume = useResume();
const motion = useMotionStore();
const { reduced } = storeToRefs(motion);
const themeStore = useThemeStore();
const router = useRouter();

const { projects, posts } = useContentIndex();

const username = ref("user");

interface BufferEntry {
  id: string;
  input: string;
  output: OutputEntry;
}

const buffer = ref<BufferEntry[]>([]);
const history = ref<string[]>([]);
const input = ref("");
const promptRef = ref<InstanceType<typeof ResumePrompt> | null>(null);

let entryCounter = 0;
function nextId() {
  entryCounter += 1;
  return `entry-${entryCounter}`;
}

function buildContext(): DispatchContext | null {
  if (!resume.value) return null;
  return {
    resume: resume.value,
    projects: projects.value,
    posts: posts.value,
    themeMode: themeStore.mode,
    themeName: themeStore.active,
    themes: themeStore.offered,
    prompt: { user: username.value },
  };
}

// Set on unmount so in-flight typing/intro loops stop touching state.
let cancelled = false;
onBeforeUnmount(() => { cancelled = true; });

async function typeInto(text: string, speed = 45) {
  if (cancelled) return;
  if (reduced.value) {
    input.value = text;
    return;
  }
  input.value = "";
  for (let i = 0; i < text.length; i++) {
    if (cancelled) return;
    // reduced can flip mid-type (motion preference is read after hydration)
    if (reduced.value) {
      input.value = text;
      return;
    }
    input.value += text[i];
    await new Promise((r) => setTimeout(r, speed));
  }
}

function appendEntry(inputText: string, output: Exclude<OutputEntry, null>): string {
  const id = nextId();
  buffer.value = [...buffer.value, { id, input: inputText, output }];
  return id;
}

async function runThemeSwitch(raw: string, id: ThemeId | null) {
  const name = id ?? "site default";
  const text = (line: string) => ({ kind: "text" as const, text: `theme: ${line}` });
  const entryId = appendEntry(raw, text(`loading ${name}...`));
  // Quiet: the answer is in the output, not in the page's own notice.
  const result = await themeStore.switchTheme(id, { quiet: true });
  if (cancelled) {
    // Nobody sees this output any more: the visitor has gone to another page.
    if (result === "failed" && id) themeStore.noteFailure(id);
    return;
  }
  const output = text({
    switched: name,
    failed: `could not load ${name}`,
    overtaken: `${name} skipped, a newer pick took over`,
  }[result]);
  // The output may have been cleared meanwhile.
  if (!buffer.value.some((entry) => entry.id === entryId)) appendEntry(raw, output);
  else buffer.value = buffer.value.map((entry) => (entry.id === entryId ? { ...entry, output } : entry));
}

async function runCommand(cmd: string) {
  if (cancelled) return;
  const ctx = buildContext();
  if (!ctx) return;

  const parsed = parseInput(cmd.trim());
  if (parsed.cmd === "") {
    input.value = "";
    return;
  }

  history.value = [...history.value, parsed.raw];

  const output = dispatchCommand(parsed, ctx);
  if (output === null) return; // Narrows type; empty-cmd is already returned above.

  if (output.kind === "clear") {
    buffer.value = [];
  } else if (output.kind === "navigate") {
    router.push(output.path);
  } else if (output.kind === "theme") {
    themeStore.setMode(output.mode);
    appendEntry(parsed.raw, { kind: "text", text: `theme: ${output.mode}` });
  } else if (output.kind === "themeName") {
    // A theme can take seconds to load: free the prompt first, and leave what is typed meanwhile alone.
    input.value = "";
    await runThemeSwitch(parsed.raw, output.id);
    return;
  } else if (output.kind === "print") {
    if (typeof window !== "undefined") window.print();
  } else {
    appendEntry(parsed.raw, output);
  }

  input.value = "";
  await nextTick();
  promptRef.value?.focus();
}

function onSidebarRun(cmd: string) {
  typeInto(cmd).then(() => runCommand(cmd));
}

function onCandidates(candidates: string[]) {
  appendEntry("", { kind: "text", text: candidates.join("  ") });
}

async function runIntro() {
  const introCmd = "whoami";
  await typeInto(introCmd);
  if (cancelled) return;
  await new Promise((r) => setTimeout(r, reduced.value ? 0 : 150));
  if (cancelled) return;
  await runCommand(introCmd);
  if (cancelled) return;

  if (typeof window !== "undefined") {
    const key = "ds-terminal-tip-seen";
    if (!window.sessionStorage.getItem(key)) {
      await new Promise((r) => setTimeout(r, reduced.value ? 0 : 400));
      if (cancelled) return;
      appendEntry("", {
        kind: "text",
        text: "[tip: type 'help' for all commands, or try 'grep Vue' · ↑/↓ for history · Tab to complete]",
      });
      window.sessionStorage.setItem(key, "1");
    }
  }
}

const introRan = ref(false);

onMounted(() => {
  username.value = useRandomUsername() || "user";
});

watch(
  resume,
  (r) => {
    if (r && !introRan.value) {
      introRan.value = true;
      runIntro();
    }
  },
  { immediate: true }
);
</script>

<template>
  <div class="grid grid-cols-[240px_1fr] max-lg:grid-cols-1 max-lg:grid-rows-[auto_minmax(0,1fr)] gap-4 h-[calc(100dvh-6rem)] max-w-[1280px] mx-auto px-4 md:px-8">
    <ResumeSidebar class="min-w-0 max-lg:order-first" @run="onSidebarRun" />
    <div class="flex flex-col min-h-0 min-w-0 pt-6 pb-2">
      <ResumeBuffer :entry-count="buffer.length" @focus-input="() => promptRef?.focus()">
        <ResumeEntry v-for="entry in buffer" :key="entry.id" :input="entry.input" :output="entry.output" />
      </ResumeBuffer>
      <ResumePrompt
        ref="promptRef"
        v-model="input"
        :history="history"
        :username="username"
        :commands="['whoami','cat summary.md','cat experience.md','cat education.md','ls','ls skills/','ls projects/','ls writing/','contact','help','clear','pdf','date','uname','echo','sudo','exit','logout','theme','grep']"
        :project-slugs="projects.map((p) => p.slug)"
        :post-slugs="posts.map((p) => p.slug)"
        @submit="runCommand"
        @candidates="onCandidates"
      />
    </div>
  </div>
</template>
