import { onScopeDispose, ref, shallowRef, watch, type Ref } from "vue";
import type { Issue } from "#shared/types/admin";
import type { MinimarkBody } from "#shared/types/content";

export const PREVIEW_DELAY_MS = 300;

const UPDATE_FAILED = "The preview could not be updated. It tries again when you change the text.";

type Refusal = { ok: false; issues: Issue[] };

export interface DraftPreview {
  /** The last text that rendered; null until the first one does. */
  body: Ref<MinimarkBody | null>;
  /** A sentence for the author while the newest text has not rendered. */
  error: Ref<string | null>;
}

/** Renders the text a moment after the last change. An answer for a text that has changed since is dropped. */
export function useDraftPreview(
  bodyMd: Ref<string>,
  render: (md: string) => Promise<MinimarkBody | Refusal>,
  opts: { delayMs?: number } = {},
): DraftPreview {
  // Shallow: a body is replaced as a whole, never changed.
  const body = shallowRef<MinimarkBody | null>(null);
  const error = ref<string | null>(null);
  let latest = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function update(ticket: number): Promise<void> {
    // Shown to the author below, as a refusal without a reason of its own.
    const result = await render(bodyMd.value).catch((): Refusal => ({ ok: false, issues: [] }));
    if (ticket !== latest) return;
    if ("issues" in result) {
      error.value = result.issues[0]?.message ?? UPDATE_FAILED;
      return;
    }
    body.value = result;
    error.value = null;
  }

  function schedule(): void {
    const ticket = ++latest;
    clearTimeout(timer);
    timer = setTimeout(() => void update(ticket), opts.delayMs ?? PREVIEW_DELAY_MS);
  }

  watch(bodyMd, schedule, { immediate: true });
  onScopeDispose(() => {
    latest += 1;
    clearTimeout(timer);
  });

  return { body, error };
}
