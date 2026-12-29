import type { PublishFailure } from "~/composables/useAdminApi";
import type { Done } from "~/composables/useCacheWarning";

// Sentences for the author. An error itself is never shown or logged: it holds the request's CSRF token.

export const DELETED_ELSEWHERE = "This item was deleted elsewhere. Copy your text before you leave.";

export const CHANGED_ELSEWHERE =
  "This item was changed elsewhere, perhaps in another tab. Copy what you need from this page, then reload it.";

const SESSION_ENDED = "Your session has ended. Copy your text, then sign in again.";
const NO_ANSWER = "The server did not answer.";

/** Why a save failed, from the status of its answer; undefined when none came. */
export function saveFailure(status: number | undefined): string {
  switch (status) {
    case undefined:
      return `${NO_ANSWER} Your last changes are only on this page. They are saved with your next change, or when you press Ctrl+S.`;
    case 400:
      return "The server refused your last changes. The text may be too long.";
    case 401:
      return SESSION_ENDED;
    case 404:
      return DELETED_ELSEWHERE;
    default:
      return "Your last changes were not saved. They are saved with your next change, or when you press Ctrl+S.";
  }
}

/** Why the server refused a publish. A conflict has no sentence here: the editor shows it as its state. */
export function publishFailure({ status, reason }: PublishFailure): string | null {
  if (reason === "conflict") return null;
  if (reason === "no-draft") {
    return "There is nothing to publish: the draft was already published or discarded. Reload the page to see the current version.";
  }
  if (status === 401) return `Not published. ${SESSION_ENDED}`;
  if (status === 404) return DELETED_ELSEWHERE;
  if (status === 422) return "Not published: some parts need a correction.";
  return "Not published. Try again.";
}

export const PUBLISH_UNKNOWN = `${NO_ANSWER} The item may or may not be published: reload the page to see.`;
export const PUBLISH_UNSAVED = "Not published: your last changes are not saved.";

/** What a write that did not clear the cache means for visitors. */
export function cacheWarning(done: Done): string {
  const what = done === "Unknown" ? "The item may be published and the cache not cleared" : `${done}, but the cache was not cleared`;
  return `${what}: visitors may see the old page until the next purge (see the admin runbook).`;
}

export const CACHE_CLEARED = "The cache is cleared. Visitors see the current pages.";

/** Why a discard failed, from the status of its answer. */
export function discardFailure(status: number | undefined): string {
  if (status === undefined) return `${NO_ANSWER} The draft may or may not be discarded: reload the page to see.`;
  if (status === 401) return SESSION_ENDED;
  if (status === 404) return DELETED_ELSEWHERE;
  return "The draft was not discarded. Try again.";
}

export const DISCARD_UNSAVED = "Not discarded: your last changes are not saved.";

/** Why a delete failed, from the status of its answer. */
export function deleteFailure(status: number | undefined): string {
  if (status === undefined) return `${NO_ANSWER} The item may or may not be deleted: reload the page to see.`;
  if (status === 401) return `Not deleted. ${SESSION_ENDED}`;
  return "Not deleted. Try again.";
}

/** What the author loses with a delete. */
export function deleteLoss({ hasDraft, isPublished }: { hasDraft: boolean; isPublished: boolean }): string {
  const lost = isPublished
    ? `Its public page goes away${hasDraft ? ", and the draft with your unpublished changes is lost" : ""}.`
    : "The draft is lost. It was never published.";
  return `${lost} You cannot undo this.`;
}

/** Why Publish is held. */
export const HOLD = {
  invalid: "Some fields need a correction before you can publish.",
  uploading: "An image is still uploading.",
  placeholder: "An image in the text is not finished. Delete its placeholder, then add the image again.",
  nothing: "There are no changes to publish.",
} as const;

export const LEAVE_UNSAVED = "Your last changes are not saved. Leave without them?";
export const LEAVE_CONFLICT = "This item was changed elsewhere, and your version is only on this page. Leave without it?";
export const LEAVE_PUBLISHING =
  "This item is still being published. If you leave now, you will not see whether it worked. Leave anyway?";
export const LEAVE_UPLOADING =
  "An image is still uploading. If you leave now, it will be missing from the text. Leave anyway?";
