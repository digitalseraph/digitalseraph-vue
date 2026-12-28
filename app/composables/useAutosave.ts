import { onScopeDispose, ref, watch, type Ref } from "vue";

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
}

/** Asks before the page closes unless all is saved. A conflict counts too: its edits are only on this page. */
function useLeaveQuestion(state: Ref<AutosaveState>): void {
  // One listener per autosave, so none removes another's.
  const askBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault();
  const stopAsking = () => window.removeEventListener("beforeunload", askBeforeLeaving);
  watch(
    state,
    (now) => {
      if (now === "saved") stopAsking();
      else window.addEventListener("beforeunload", askBeforeLeaving);
    },
    { flush: "sync" },
  );
  onScopeDispose(stopAsking);
}

/** Holds the latest edit until it is stored, and saves one edit at a time. */
function createSaveQueue<T>(save: Save<T>, state: Ref<AutosaveState>) {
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
    /** Saves the latest edit, after the running save if there is one. Never rejects. */
    run(): Promise<void> {
      due = latest;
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
  const queue = createSaveQueue(save, state);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isDisposed = false;

  function saveNow(): Promise<void> {
    clearTimeout(timer);
    return queue.run();
  }

  function schedule(value: T): void {
    if (state.value === "conflict") return;
    queue.put(value);
    clearTimeout(timer);
    // With its owner gone there is no later.
    if (isDisposed) void saveNow();
    else timer = setTimeout(saveNow, opts.delayMs ?? AUTOSAVE_DELAY_MS);
  }

  async function flush(): Promise<boolean> {
    do await saveNow();
    while (state.value === "unsaved");
    return state.value === "saved";
  }

  useLeaveQuestion(state);
  onScopeDispose(() => {
    isDisposed = true;
    void saveNow();
  });

  return { state, schedule, flush };
}
