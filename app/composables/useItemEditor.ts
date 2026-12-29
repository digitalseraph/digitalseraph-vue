import { computed, ref, shallowRef } from "vue";
import type { EditableItem, Issue } from "#shared/types/admin";
import { statusOf, type AdminApi } from "~/composables/useAdminApi";
import { useAutosave, type AutosaveState } from "~/composables/useAutosave";
import { useCacheWarning } from "~/composables/useCacheWarning";
import { useDraftActions } from "~/composables/useDraftActions";
import { useUnloadQuestion } from "~/composables/useUnloadQuestion";
import { useUploadStatus } from "~/composables/useUploadStatus";
import { CONTENT_SCHEMAS } from "~/utils/admin/contentSchemas";
import { createDraftStore, type DraftEdit, type DraftStore } from "~/utils/admin/draftStore";
import {
  DELETED_ELSEWHERE,
  LEAVE_CONFLICT,
  LEAVE_PUBLISHING,
  LEAVE_UNSAVED,
  LEAVE_UPLOADING,
  saveFailure,
} from "~/utils/admin/editorMessages";
import { FIELD_HINTS, describeSchema, emptyRecord } from "~/utils/admin/schemaFields";

/** An item that was never saved starts with empty fields, so the form does not ask for whole groups. */
function startData({ ref: { type }, data, hasDraft, neverPublished }: EditableItem): Record<string, unknown> {
  if (hasDraft || !neverPublished) return data;
  return emptyRecord(describeSchema(CONTENT_SCHEMAS[type], FIELD_HINTS[type]));
}

/** What the author edits, and its autosave. The server's answers never change the data or the text. */
function useDraft(item: EditableItem, store: DraftStore) {
  const data = shallowRef(startData(item));
  const bodyMd = ref(item.bodyMd ?? "");
  /** A new array for each answer, as AdminForm needs it. */
  const issues = shallowRef<Issue[]>([]);
  const bodyIssues = shallowRef<string[]>([]);
  const saveProblem = ref<string | null>(null);
  /** A publish or a discard found another version on the server; the next save would too. */
  const isStale = ref(false);
  let latest: DraftEdit | null = null;

  function failSave(message: string): never {
    saveProblem.value = message;
    throw new Error(message);
  }

  const { state: saveState, schedule, flush, pause, resume } = useAutosave<DraftEdit>(async (edit) => {
    const result = await store.save(edit).catch((error: unknown) => failSave(saveFailure(statusOf(error))));
    if (!result.ok && result.reason === "not-found") failSave(DELETED_ELSEWHERE);
    saveProblem.value = null;
    if (!result.ok) return "conflict";
    isStale.value = false;
    if (edit === latest) issues.value = result.issues;
    return "saved";
  });

  function edit(next: Partial<DraftEdit>): void {
    if (next.data) data.value = next.data;
    if (next.bodyMd !== undefined) {
      bodyMd.value = next.bodyMd;
      bodyIssues.value = [];
    }
    latest = { data: data.value, ...(item.bodyMd !== null && { bodyMd: bodyMd.value }) };
    schedule(latest);
  }

  /** Remembers the content of now, and gives what shows the issues a server found in it, unless it was edited since. */
  function issuesOfNow(): (found: Issue[]) => void {
    const sent = latest;
    return (found) => {
      if (latest !== sent) return;
      const isAboutBody = ({ path }: Issue) => path[0] === "bodyMd";
      issues.value = found.filter((issue) => !isAboutBody(issue));
      bodyIssues.value = found.filter(isAboutBody).map(({ message }) => message);
    };
  }

  const state = computed<AutosaveState>(() => (isStale.value ? "conflict" : saveState.value));
  return { data, bodyMd, issues, bodyIssues, saveProblem, isStale, state, edit, flush, pause, resume, issuesOfNow };
}

/** The editor of one loaded item: saving, publishing, discarding, deleting and leaving. Use a new one for each load. */
export function useItemEditor(item: EditableItem, api: AdminApi) {
  const store = createDraftStore(item, api);
  const { isStale, issuesOfNow, pause, resume, ...draft } = useDraft(item, store);
  const { uploads, ...uploading } = useUploadStatus(api.upload);
  /** The form's own answer. */
  const valid = ref(false);
  const { report: reportCache } = useCacheWarning(api);
  const { isDeleted, ...actions } = useDraftActions({
    ...draft, store, isStale, issuesOfNow, uploads, valid, pause, resume, reportCache,
  });

  const isPublishing = () => actions.busy.value === "publish";
  useUnloadQuestion(() => isPublishing() || uploads.value > 0);

  /** Whether the page may go: at once when all is saved, else after a question. */
  async function mayLeave(): Promise<boolean> {
    // First, because saving waits for the publish, and its outcome shows on this page only.
    if (isPublishing() && !window.confirm(LEAVE_PUBLISHING)) return false;
    const isSaved = await draft.flush();
    // Also one that was confirmed while this waited. When it failed, the text is there again and all of this counts.
    if (actions.busy.value === "delete") return (await isDeleted()) || mayLeave();
    if (draft.state.value === "conflict") return window.confirm(LEAVE_CONFLICT);
    if (!isSaved) return window.confirm(LEAVE_UNSAVED);
    return uploads.value === 0 || window.confirm(LEAVE_UPLOADING);
  }

  const { hasDraft, isPublished } = store;
  return { ...draft, ...uploading, ...actions, hasDraft, isPublished, valid, mayLeave };
}
