import { MAX_TITLE_LENGTH, SLUG_PATTERN } from "#shared/itemRules";
import type { ItemType } from "~/composables/useAdminApi";
import { slugify } from "./slugify";

/** What to say next to a field, or above the buttons when it is about neither field. */
export type NewItemErrors = { title?: string; slug?: string; form?: string };

/** The author's own date as `YYYY-MM-DD`, which can be another day than the one in UTC. */
export function localDate(now: Date): string {
  const [month, day] = [now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, "0"));
  return `${now.getFullYear()}-${month}-${day}`;
}

/** The slug to offer for a title; empty when the title has no letter or digit for one. */
export function suggestSlug(type: ItemType, title: string, today: string): string {
  const slug = slugify(title);
  return type === "writing" && slug ? `${today}-${slug}` : slug;
}

function slugProblem(slug: string): string | undefined {
  if (!slug) return "Enter a slug.";
  if (SLUG_PATTERN.test(slug)) return undefined;
  return "Use lowercase letters, digits and hyphens only, 100 at most. Start with a letter or a digit.";
}

function titleProblem(title: string): string | undefined {
  if (!title) return "Enter a title.";
  return title.length > MAX_TITLE_LENGTH ? `Use ${MAX_TITLE_LENGTH} characters at most.` : undefined;
}

/** What the server would refuse; empty when there is nothing. */
export function checkNewItem(item: { title: string; slug: string }): NewItemErrors {
  const [title, slug] = [titleProblem(item.title), slugProblem(item.slug)];
  return { ...(title && { title }), ...(slug && { slug }) };
}

/** After a create that worked, when the way to the editor did not. */
export const CREATED_NOT_OPENED = "Created, but the editor did not open. Close this, then open the item from the list.";

/** Why nothing was created, from the status of the answer; undefined when none came. The error itself is never shown. */
export function createFailure(status: number | undefined): NewItemErrors {
  switch (status) {
    case undefined:
      return {
        form: "The server did not answer. The item may or may not be created: try again, or close this and look for it in the list.",
      };
    case 401:
      return { form: "Not created. Your session has ended: sign in again." };
    case 409:
      return { slug: "That slug is taken" };
    default:
      return { form: "Not created. Try again." };
  }
}
