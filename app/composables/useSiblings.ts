import { computed } from "vue";
import { useRouter } from "vue-router";
import { useArrowNav } from "~/composables/useArrowNav";
import { getPostSiblings } from "~/utils/postNav";
import { stemToSlug } from "~/utils/slug";
import type { WorkCollectionItem, WritingCollectionItem } from "@nuxt/content";

interface SiblingRef { slug: string; title: string }
interface Siblings { prev: SiblingRef | null; next: SiblingRef | null }

// j/k and arrow keys step through siblings
function useSiblingNav(siblings: { value: Siblings }, base: string) {
  const router = useRouter();
  useArrowNav({
    prev: () => { if (siblings.value.prev) router.push(`${base}/${siblings.value.prev.slug}`); },
    next: () => { if (siblings.value.next) router.push(`${base}/${siblings.value.next.slug}`); },
  });
}

/** Prev (older) and next (newer) projects; the index is newest first. */
export function useProjectSiblings(project: () => WorkCollectionItem) {
  const { projects } = useContentIndex();
  const slug = computed(() => stemToSlug(project().stem));

  const siblings = computed<Siblings>(() => {
    const idx = projects.value.findIndex((p) => p.slug === slug.value);
    const toRef = (p: (typeof projects.value)[number] | undefined) =>
      p ? { slug: p.slug, title: p.title } : null;
    return {
      prev: toRef(projects.value[idx + 1]),
      next: toRef(projects.value[idx - 1]),
    };
  });

  useSiblingNav(siblings, "/work");
  return siblings;
}

/** Prev (older) and next (newer) posts. */
export function usePostSiblings(post: () => WritingCollectionItem) {
  const { posts } = useContentIndex();
  const slug = computed(() => stemToSlug(post().stem));

  // getPostSiblings keys on stem; the index exposes slugs.
  const siblings = computed<Siblings>(() =>
    getPostSiblings(
      posts.value.map((p) => ({ stem: `writing/${p.slug}`, title: p.title, date: p.date })),
      `writing/${slug.value}`,
    ),
  );

  useSiblingNav(siblings, "/writing");
  return siblings;
}
