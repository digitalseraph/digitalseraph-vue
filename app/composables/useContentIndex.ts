import { toPostRef, toProjectRef } from "~/utils/contentIndex";
import type { ProjectRef, ResumePostRef } from "~/utils/resumeDispatcher";

/**
 * One lightweight index of projects and published posts (no bodies), shared by
 * the palette, terminal, error page and prev/next nav. Selecting only the
 * listed fields keeps post bodies out of every page payload.
 */
export function useContentIndex() {
  const { data } = useAsyncData("content-index", async () => {
    const [projects, posts] = await Promise.all([
      queryCollection("work")
        .select("stem", "title", "year", "role", "stack", "summary")
        .order("year", "DESC")
        .all(),
      queryCollection("writing")
        .select("stem", "title", "date", "excerpt", "tags")
        .where("draft", "=", false)
        .order("date", "DESC")
        .all(),
    ]);
    return { projects: projects.map(toProjectRef), posts: posts.map(toPostRef) };
  });

  return {
    projects: computed<ProjectRef[]>(() => data.value?.projects ?? []),
    posts: computed<ResumePostRef[]>(() => data.value?.posts ?? []),
  };
}
