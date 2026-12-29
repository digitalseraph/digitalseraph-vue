import { computed, ref, type Ref } from "vue";
import type { Issue, PublishResponse } from "#shared/types/admin";
import { statusOf, type PublishFailure } from "~/composables/useAdminApi";
import type { AutosaveState } from "~/composables/useAutosave";
import type { DraftStore } from "~/utils/admin/draftStore";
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

interface DraftContext {
  store: DraftStore;
  state: Readonly<Ref<AutosaveState>>;
  isStale: Ref<boolean>;
  bodyMd: Readonly<Ref<string>>;
  uploads: Readonly<Ref<number>>;
  valid: Readonly<Ref<boolean>>;
  flush: () => Promise<boolean>;
  issuesOfNow: () => (found: Issue[]) => void;
}

/** What may be done now. */
function useHolds({ store, state, bodyMd, uploads, valid }: DraftContext) {
  /** "Publish" or "discard" while it runs. */
  const busy = ref<"publish" | "discard" | null>(null);
  const publishHold = computed(() => {
    if (state.value === "conflict") return CHANGED_ELSEWHERE;
    if (!valid.value) return HOLD.invalid;
    if (uploads.value > 0) return HOLD.uploading;
    if (hasUploadPlaceholder(bodyMd.value)) return HOLD.placeholder;
    return store.hasDraft.value || state.value !== "saved" ? null : HOLD.nothing;
  });
  const canPublish = computed(() => !busy.value && !publishHold.value);
  const hasDiscard = computed(() => store.hasDraft.value && store.isPublished.value);
  const canDiscard = computed(
    () => hasDiscard.value && !busy.value && state.value !== "conflict" && uploads.value === 0,
  );
  return { busy, publishHold, canPublish, hasDiscard, canDiscard };
}

/** Publish and discard. Both save first, and neither goes on when that fails. */
export function useDraftActions(context: DraftContext) {
  const { store, isStale, flush, issuesOfNow } = context;
  const { busy, ...holds } = useHolds(context);
  /** Why the last publish or discard did not happen. */
  const problem = ref<string | null>(null);
  const published = ref<{ at: number; purge: PublishResponse["purge"] } | null>(null);

  function start(action: "publish" | "discard"): void {
    busy.value = action;
    problem.value = null;
    published.value = null;
  }

  function refuse(failure: PublishFailure, showIssues: (found: Issue[]) => void): void {
    if (failure.reason === "conflict") isStale.value = true;
    problem.value = publishFailure(failure);
    if (failure.issues) showIssues(failure.issues);
  }

  async function sendPublish(): Promise<void> {
    const showIssues = issuesOfNow();
    // The error is not kept: only that no answer came.
    const result = await store.publish().catch(() => null);
    if (!result) problem.value = PUBLISH_UNKNOWN;
    else if (result.ok) published.value = { at: result.publishedAt, purge: result.purge };
    else refuse(result, showIssues);
  }

  async function publish(): Promise<void> {
    if (!holds.canPublish.value) return;
    start("publish");
    if (!(await flush())) problem.value = PUBLISH_UNSAVED;
    // Asked again, because of what was typed or dropped while it saved.
    else if (!holds.publishHold.value) await sendPublish();
    busy.value = null;
  }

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
    if (!holds.canDiscard.value) return false;
    start("discard");
    const failure = await sendDiscard();
    if (!failure) return true;
    problem.value = failure.problem;
    busy.value = null;
    return false;
  }

  return { ...holds, busy, problem, published, publish, discard };
}
