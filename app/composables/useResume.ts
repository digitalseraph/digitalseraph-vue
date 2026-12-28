import type { Ref } from "vue";
import type { ResumeItem } from "#shared/types/content";
import { fetchOrNull } from "~/utils/fetchContent";

export function useResume(): Ref<ResumeItem | null | undefined> {
  const { data } = useAsyncData("resume", () => fetchOrNull<ResumeItem>("/api/content/resume"));
  return data;
}
