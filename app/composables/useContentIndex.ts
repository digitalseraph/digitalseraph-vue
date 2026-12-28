import { fetchContent } from "~/utils/fetchContent";
import type { ContentIndexRows } from "#shared/types/content";
import { toPostRef, toProjectRef } from "~/utils/contentIndex";
import type { ProjectRef, ResumePostRef } from "~/utils/resumeDispatcher";

/**
 * One lightweight index of projects and published posts (no bodies), shared by
 * the palette, terminal, error page and prev/next nav. The refs endpoint sends only
 * the listed fields, which keeps post bodies out of every page payload.
 */
export function useContentIndex() {
  const { data } = useAsyncData("content-index", async () => {
    const { projects, posts } = await fetchContent<ContentIndexRows>("/api/content/refs");
    return { projects: projects.map(toProjectRef), posts: posts.map(toPostRef) };
  });

  return {
    projects: computed<ProjectRef[]>(() => data.value?.projects ?? []),
    posts: computed<ResumePostRef[]>(() => data.value?.posts ?? []),
  };
}
