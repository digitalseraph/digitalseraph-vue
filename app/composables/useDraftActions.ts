import { computed, ref, type Ref } from "vue";
import type { Issue } from "#shared/types/admin";
import { statusOf, type PublishFailure } from "~/composables/useAdminApi";
import type { AutosaveState } from "~/composables/useAutosave";
import { useItemDeletion, type DeletionContext } from "~/composables/useItemDeletion";
import {
  CHANGED_ELSEWHERE,
  DISCARD_UNSAVED,
  HOLD,
  PUBLISH_UNKNOWN,
  PUBLISH_UNSAVED,
  discardFailure,
  publishFailure,
} from "~/utils/admin/editorMessages";
import { hasUploadPlaceholder } from "~/utils/admin/imageInsert";

interface DraftContext extends DeletionContext {
  state: Readonly<Ref<AutosaveState>>;
  isStale: Ref<boolean>;
  bodyMd: Readonly<Ref<string>>;
  valid: Readonly<Ref<boolean>>;
  flush: () => Promise<boolean>;
  issuesOfNow: () => (found: Issue[]) => void;
}

type Action = "publish" | "discard" | "delete";

/** The action that runs, or the outcome of the last one. */
function useRun() {
  const busy = ref<Action | null>(null);
  /** Why the last action did not happen. */
  const problem = ref<string | null>(null);
  /** When the last publish happened. */
  const publishedAt = ref<number | null>(null);

  function start(action: Action): void {
    busy.value = action;
    problem.value = null;
    publishedAt.value = null;
  }
  return { busy, problem, publishedAt, start };
}
type Run = ReturnType<typeof useRun>;

/** Saves first, and does not go on when that fails. */
function usePublish(context: DraftContext, { busy, problem, publishedAt, start }: Run) {
  const { store, state, bodyMd, uploads, valid, isStale, flush, issuesOfNow, reportCache } = context;
  const publishHold = computed(() => {
    if (state.value === "conflict") return CHANGED_ELSEWHERE;
    if (!valid.value) return HOLD.invalid;
    if (uploads.value > 0) return HOLD.uploading;
    if (hasUploadPlaceholder(bodyMd.value)) return HOLD.placeholder;
    return store.hasDraft.value || state.value !== "saved" ? null : HOLD.nothing;
  });
  const canPublish = computed(() => !busy.value && !publishHold.value);

  function refuse(failure: PublishFailure, showIssues: (found: Issue[]) => void): void {
    if (failure.reason === "conflict") isStale.value = true;
    problem.value = publishFailure(failure);
    if (failure.issues) showIssues(failure.issues);
  }

  async function sendPublish(): Promise<void> {
    const showIssues = issuesOfNow();
    // The error is not kept: only that no answer came.
    const result = await store.publish().catch(() => null);
    if (!result) {
      problem.value = PUBLISH_UNKNOWN;
      // It may have worked, and a purge too many does no harm.
      reportCache("Unknown", "failed");
    } else if (result.ok) {
      publishedAt.value = result.publishedAt;
      // Here and not in the editor, which can be gone by now.
      reportCache("Published", result.purge);
    } else {
      refuse(result, showIssues);
    }
  }

  async function publish(): Promise<void> {
    if (!canPublish.value) return;
    start("publish");
    if (!(await flush())) problem.value = PUBLISH_UNSAVED;
    // Asked again, because of what was typed or dropped while it saved.
    else if (!publishHold.value) await sendPublish();
    busy.value = null;
  }

  return { publishHold, canPublish, publish };
}

/** Saves first, and does not go on when that fails. */
function useDiscard({ store, state, uploads, isStale, flush }: DraftContext, { busy, problem, start }: Run) {
  const hasDiscard = computed(() => store.hasDraft.value && store.isPublished.value);
  const canDiscard = computed(
    () => hasDiscard.value && !busy.value && state.value !== "conflict" && uploads.value === 0,
  );

  /** The reason why the draft is still there, or null when it is gone. */
  async function sendDiscard(): Promise<{ problem: string | null } | null> {
    if (!(await flush())) return { problem: DISCARD_UNSAVED };
    try {
      if ((await store.discard()) === "ok") return null;
      isStale.value = true;
      return { problem: null };
    } catch (error) {
      return { problem: discardFailure(statusOf(error)) };
    }
  }

  /** True when the draft is gone. The page then loads the item again, and this editor stays busy until it goes. */
  async function discard(): Promise<boolean> {
    if (!canDiscard.value) return false;
    start("discard");
    const failure = await sendDiscard();
    if (!failure) return true;
    problem.value = failure.problem;
    busy.value = null;
    return false;
  }

  return { hasDiscard, canDiscard, discard };
}

/** Publish, discard and delete. One runs at a time. */
export function useDraftActions(context: DraftContext) {
  const run = useRun();
  const { busy, problem, publishedAt } = run;
  return {
    ...usePublish(context, run),
    ...useDiscard(context, run),
    ...useItemDeletion(context, run),
    busy,
    problem,
    publishedAt,
  };
}
