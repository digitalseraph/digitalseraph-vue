import { onBeforeUnmount, onMounted, ref } from "vue";

const START = { tilt: 60, turn: -22 };
const TILT = { min: 12, max: 82 };
const DRAG_STARTS_AT = 5;
const OPEN_MS = 1500;

const clampTilt = (value: number): number => Math.max(TILT.min, Math.min(TILT.max, value));

/** The state of a stack of plates: how far it is pulled apart, how it is turned, which plate lights up. */
export function usePlates(initial = 0) {
  /** 0: one flat page. 1: pulled apart. */
  const amount = ref(initial);
  const tilt = ref(START.tilt);
  const turn = ref(START.turn);
  /** The plates that a request lights up right now. */
  const lit = ref<number | null>(null);
  const isCalm = ref(false);
  const isDragging = ref(false);
  let frame = 0;
  let drag: { x: number; y: number; tilt: number; turn: number } | null = null;

  function pullTo(target: number, ms = OPEN_MS): void {
    cancelAnimationFrame(frame);
    if (isCalm.value) {
      amount.value = target;
      return;
    }
    const from = amount.value;
    const start = performance.now();
    const step = (now: number): void => {
      const part = Math.max(0, Math.min((now - start) / ms, 1));
      const eased = part < 0.5 ? 4 * part ** 3 : 1 - (-2 * part + 2) ** 3 / 2;
      amount.value = from + (target - from) * eased;
      if (part < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  function onPointerDown(event: PointerEvent): void {
    if (amount.value < 0.1 || event.button) return;
    drag = { x: event.clientX, y: event.clientY, tilt: tilt.value, turn: turn.value };
  }
  function onPointerMove(event: PointerEvent): void {
    if (!drag) return;
    const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y];
    if (!isDragging.value && Math.hypot(dx, dy) < DRAG_STARTS_AT) return;
    isDragging.value = true;
    turn.value = drag.turn + dx * 0.22;
    tilt.value = clampTilt(drag.tilt - dy * 0.18);
  }
  function onPointerUp(): void {
    drag = null;
    // After the click that ends the drag, so that it opens no link.
    setTimeout(() => (isDragging.value = false));
  }

  function turnBy(byTurn: number, byTilt: number): void {
    turn.value += byTurn;
    tilt.value = clampTilt(tilt.value + byTilt);
  }

  onMounted(() => {
    isCalm.value = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  });
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);
  });

  return { amount, tilt, turn, lit, isCalm, isDragging, pullTo, turnBy, onPointerDown, stop: () => cancelAnimationFrame(frame) };
}

export type Plates = ReturnType<typeof usePlates>;
