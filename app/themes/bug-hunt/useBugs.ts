import { computed, onBeforeUnmount, onMounted, ref, type Ref } from "vue";
import { createWalker, walk, type Breakage, type Walker } from "./engine/bugs";

const SPLAT_MS = 2600;
const COLOURS = 6;

export interface Issue extends Breakage {
  isFixed: boolean;
  colour: number;
}
interface Splat {
  key: number;
  x: number;
  y: number;
  turn: number;
  message: string;
}

/** Bugs that walk over `field`, and the damage they do. Fixing an issue squashes its bug. */
export function useBugs(field: Ref<HTMLElement | null>, first: () => Breakage[]) {
  const issues = ref<Issue[]>([]);
  const splats = ref<Splat[]>([]);
  const isPaused = ref(false);
  const isCalm = ref(false);
  const news = ref("");
  /** The bugs are there, or it is known that there are none. */
  const isReady = ref(false);
  /** The ids of what is broken right now. Nothing is until the bugs are there. */
  const broken = computed(() => new Set(issues.value.filter((i) => !i.isFixed).map((i) => i.id)));
  const open = computed(() => broken.value.size);

  const walkers = new Map<string, Walker>();
  const elements = new Map<string, HTMLElement>();
  let pointer: { x: number; y: number } | null = null;
  let frame = 0;
  let last = 0;
  let keys = 0;
  let isVisible = true;
  let sight: IntersectionObserver | undefined;
  const timers: ReturnType<typeof setTimeout>[] = [];

  const sizeOf = () => ({ width: field.value?.clientWidth ?? 0, height: field.value?.clientHeight ?? 0 });

  function place(id: string): void {
    const [bug, el] = [walkers.get(id), elements.get(id)];
    if (bug && el) el.style.transform = `translate(${bug.x}px, ${bug.y}px) rotate(${bug.heading + Math.PI / 2}rad)`;
  }

  function release(breakages: Breakage[]): void {
    walkers.clear();
    breakages.forEach((b, i) => walkers.set(b.id, createWalker(i, sizeOf(), Math.random)));
    issues.value = breakages.map((b, i) => ({ ...b, isFixed: false, colour: (i % COLOURS) + 1 }));
    news.value = breakages.length ? `${breakages.length} open issues` : "";
    isReady.value = true;
  }

  function fix(id: string): void {
    const issue = issues.value.find((i) => i.id === id && !i.isFixed);
    const bug = walkers.get(id);
    if (!issue || !bug) return;
    issues.value = issues.value.map((i) => (i.id === id ? { ...i, isFixed: true } : i));
    walkers.delete(id);
    const message = `fix: ${issue.fix}`;
    const splat = { key: keys++, x: bug.x, y: bug.y, turn: Math.random() * 360, message };
    splats.value = [...splats.value, splat];
    timers.push(setTimeout(() => (splats.value = splats.value.filter((s) => s.key !== splat.key)), SPLAT_MS));
    news.value = `${message}. ${open.value ? `${open.value} left` : "No known bugs"}`;
  }

  function onPointer(event: PointerEvent): void {
    const box = field.value?.getBoundingClientRect();
    // A finger lies on the bug that it squashes; only a mouse frightens them.
    pointer = box && event.pointerType === "mouse" ? { x: event.clientX - box.left, y: event.clientY - box.top } : null;
  }

  function loop(now: number): void {
    frame = requestAnimationFrame(loop);
    const dt = Math.min((now - last) / 1000, 0.04);
    last = now;
    if (isPaused.value || isCalm.value || !isVisible) return;
    const size = sizeOf();
    for (const [id, bug] of walkers) {
      walkers.set(id, walk(bug, size, pointer, dt, Math.random));
      place(id);
    }
  }

  onMounted(() => {
    isCalm.value = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    release(first());
    window.addEventListener("pointermove", onPointer);
    sight = new IntersectionObserver(([entry]) => (isVisible = entry!.isIntersecting));
    if (field.value) sight.observe(field.value);
    last = performance.now();
    frame = requestAnimationFrame(loop);
  });
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame);
    sight?.disconnect();
    timers.forEach(clearTimeout);
    window.removeEventListener("pointermove", onPointer);
  });

  return {
    issues, broken, open, splats, isPaused, isCalm, isReady, news, release, fix,
    /** The template hands over each bug's element; the loop moves it without a render. */
    hold(id: string, el: unknown): void {
      if (el instanceof HTMLElement) {
        elements.set(id, el);
        place(id);
      } else {
        elements.delete(id);
      }
    },
  };
}

export type Bugs = ReturnType<typeof useBugs>;
