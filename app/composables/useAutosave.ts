import { onScopeDispose, ref, type Ref } from "vue";
import { useUnloadQuestion } from "~/composables/useUnloadQuestion";

export const AUTOSAVE_DELAY_MS = 800;

export type AutosaveState = "saved" | "unsaved" | "failed" | "conflict";

/** A new object for each edit, so an edit made during a save is told apart from the one being saved. */
type Edit<T> = { value: T };
type Save<T> = (value: T) => Promise<"saved" | "conflict">;

export interface Autosave<T> {
  state: Ref<AutosaveState>;
  /**
   * Saves `value` after the delay, in place of any value still waiting. The value is kept, not copied, and is
   * read when its save starts: it belongs to autosave from here on, so pass one that nothing changes later.
   * After a conflict it does nothing.
   */
  schedule(value: T): void;
  /** Saves what is waiting now. True only when everything is saved, edits made in the meantime included. */
  flush(): Promise<boolean>;
  /**
   * Starts no save until `resume()`, and resolves when the running one has ended, however it ended. Edits are kept
   * meanwhile, and nothing asks before the page closes.
   */
  pause(): Promise<void>;
  /** Saves again, first what was not stored before or during the pause. */
  resume(): void;
}

/** Holds the latest edit until it is stored, and saves one edit at a time. */
function createSaveQueue<T>(save: Save<T>, state: Ref<AutosaveState>, isPaused: Readonly<Ref<boolean>>) {
  let latest: Edit<T> | null = null;
  /** The edit to save next; an edit still waiting for its delay is `latest` only. */
  let due: Edit<T> | null = null;
  let running: Promise<void> | null = null;

  async function saveEdit(edit: Edit<T>): Promise<void> {
    state.value = "unsaved";
    try {
      if ((await save(edit.value)) === "conflict") {
        latest = due = null;
        state.value = "conflict";
      } else if (latest === edit) {
        latest = null;
        state.value = "saved";
      }
    } catch {
      // Shown as the state. What went wrong is for `save` to report.
      state.value = "failed";
    }
  }

  /** Each edit is tried once: a failed one waits for the next call of `run`. */
  async function saveDue(): Promise<void> {
    let tried: Edit<T> | null = null;
    while (due && due !== tried) {
      tried = due;
      await saveEdit(tried);
    }
    running = null;
  }

  return {
    put(value: T): void {
      latest = { value };
      state.value = "unsaved";
    },
    /** Saves the latest edit, after the running save if there is one. In a pause, only the running save ends. Never rejects. */
    run(): Promise<void> {
      due = isPaused.value ? null : latest;
      if (due) running ??= saveDue();
      return running ?? Promise.resolve();
    },
  };
}

/**
 * Saves edits a moment after the last one, one save at a time. `save` rejects when the edit was not stored; the
 * next edit or `flush()` tries again. After "conflict" nothing is saved until the page is reloaded.
 */
export function useAutosave<T>(save: Save<T>, opts: { delayMs?: number } = {}): Autosave<T> {
  const state = ref<AutosaveState>("saved");
  const isPaused = ref(false);
  const queue = createSaveQueue(save, state, isPaused);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isDisposed = false;

  function saveNow(): Promise<void> {
    clearTimeout(timer);
    return queue.run();
  }

  function saveLater(): void {
    clearTimeout(timer);
    // With its owner gone there is no later.
    if (isDisposed) void saveNow();
    else timer = setTimeout(saveNow, opts.delayMs ?? AUTOSAVE_DELAY_MS);
  }

  function schedule(value: T): void {
    if (state.value === "conflict") return;
    queue.put(value);
    saveLater();
  }

  async function flush(): Promise<boolean> {
    do await saveNow();
    while (state.value === "unsaved" && !isPaused.value);
    return state.value === "saved";
  }

  function pause(): Promise<void> {
    isPaused.value = true;
    return saveNow();
  }

  function resume(): void {
    isPaused.value = false;
    saveLater();
  }

  // A conflict counts as unsaved too: its edits are only on this page.
  useUnloadQuestion(() => state.value !== "saved" && !isPaused.value);
  onScopeDispose(() => {
    isDisposed = true;
    void saveNow();
  });

  return { state, schedule, flush, pause, resume };
}
