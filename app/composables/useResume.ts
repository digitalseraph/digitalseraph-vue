import type { Ref } from "vue";
import type { ResumeCollectionItem } from "@nuxt/content";

export function useResume(): Ref<ResumeCollectionItem | null | undefined> {
  const { data } = useAsyncData("resume", () => queryCollection("resume").first());
  return data;
}
