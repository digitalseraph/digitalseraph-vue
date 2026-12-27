import { computed } from "vue";
import { useRoute } from "vue-router";
import { didYouMean, type Candidate } from "~/utils/didYouMean";

const BASE_CANDIDATES: Candidate[] = [
  { path: "/", label: "home" },
  { path: "/about", label: "about" },
  { path: "/work", label: "work" },
  { path: "/resume", label: "resume" },
  { path: "/writing", label: "writing" },
  { path: "/contact", label: "contact" },
];

/** "Did you mean" suggestion for the error page, plus a link handler that clears the error. */
export function useErrorSuggestion() {
  const path = useRoute().fullPath;
  const { projects, posts } = useContentIndex();

  const candidates = computed<Candidate[]>(() => [
    ...BASE_CANDIDATES,
    ...projects.value.map((p) => ({ path: `/work/${p.slug}`, label: p.title })),
    ...posts.value.map((p) => ({ path: `/writing/${p.slug}`, label: p.title })),
  ]);

  const suggestion = computed(() => didYouMean(path, candidates.value));

  // Plain left-click clears the error and navigates; modified clicks fall through to the browser (new tab etc.).
  function onLinkClick(e: MouseEvent, to: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    clearError({ redirect: to });
  }

  return { suggestion, onLinkClick };
}
