// Browser only: the server renders each page once, so it has nothing to keep.
let visit = 0;
let isCounting = false;
/** The visit in which each key was loaded. */
const loadedIn = new Map<string, number>();

/** A visit ends when the path changes; a jump to a heading stays in it. */
function countVisits(): void {
  if (isCounting) return;
  isCounting = true;
  useRouter().afterEach((to, from, failure) => {
    if (!failure && to.path !== from.path) visit += 1;
  });
}

/**
 * `useAsyncData` for what a page or view shows. A theme switch mounts the page again, and Nuxt drops the data
 * of an unmounted page: it would be fetched again, so a slow answer lost the scroll position and a failed one
 * replaced the page with an error. Here the data stays for the rest of the visit. A new visit loads it again.
 */
export function usePageData<T>(key: string, load: () => Promise<T>) {
  if (import.meta.server) return useAsyncData(key, load);
  countVisits();
  if (useNuxtApp().isHydrating) loadedIn.set(key, visit);

  return useAsyncData(
    key,
    async (_nuxtApp, { signal }) => {
      const startedIn = visit;
      const loaded = await load();
      // Cut off when the page went: Nuxt drops the answer, and an earlier visit's data may still be there.
      if (!signal.aborted) loadedIn.set(key, startedIn);
      return loaded;
    },
    {
      getCachedData: (cacheKey, { isHydrating, payload }, { cause }) =>
        isHydrating || (cause === "initial" && loadedIn.get(key) === visit) ? payload.data[cacheKey] : undefined,
    },
  );
}
