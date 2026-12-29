import { onBeforeUnmount, onMounted, ref, type Ref } from "vue";

interface LateAnswer {
  isLate: Readonly<Ref<boolean>>;
  /** Starts to wait for an answer. Does nothing while one is awaited already. */
  wait(): void;
  /** The answer came, or none is expected any more. */
  stop(): void;
}

/** Says when an answer takes longer than `delayMs`. The first wait starts with the component. */
export function useLateAnswer(delayMs: number): LateAnswer {
  const isLate = ref(false);
  let timer: ReturnType<typeof setTimeout> | null = null;

  function wait(): void {
    timer ??= setTimeout(() => {
      isLate.value = true;
    }, delayMs);
  }
  function stop(): void {
    if (timer) clearTimeout(timer);
    timer = null;
    isLate.value = false;
  }
  onMounted(wait);
  onBeforeUnmount(stop);

  return { isLate, wait, stop };
}
