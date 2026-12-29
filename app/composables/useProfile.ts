import { computed, type ComputedRef } from "vue";
import { profileOf, type Profile } from "~/utils/profile";

/** Title, employer and location from the resume, which the app shell loads on every page. */
export function useProfile(): ComputedRef<Profile | null> {
  const resume = useResume();
  return computed(() => profileOf(resume.value));
}
