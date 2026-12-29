import { ref, shallowRef } from "vue";
import type { EditableItem } from "#shared/types/admin";
import type { ContentRef } from "#shared/types/content";
import { statusOf, type AdminApi } from "~/composables/useAdminApi";

/** A page such as the resume has no row until its first save, which creates it. */
const neverSaved = (ref: ContentRef): EditableItem => ({
  ref,
  status: "draft",
  data: {},
  bodyMd: ref.type === "about" ? "" : null,
  hasDraft: false,
  neverPublished: true,
  draftUpdatedAt: null,
  publishedAt: null,
});

/** Loads one item: at once, and again when asked. */
export function useEditableItem(contentRef: ContentRef, api: Pick<AdminApi, "item">) {
  /** Null while it loads, and when it could not. */
  const item = shallowRef<EditableItem | null>(null);
  const failure = ref<"missing" | "failed" | null>(null);

  async function load(): Promise<void> {
    item.value = null;
    failure.value = null;
    try {
      item.value = await api.item(contentRef);
    } catch (error) {
      if (statusOf(error) !== 404) failure.value = "failed";
      else if ("slug" in contentRef) failure.value = "missing";
      else item.value = neverSaved(contentRef);
    }
  }
  void load();

  return { item, failure, load };
}
