import { computed, ref } from "vue";
import { careerOf, topTechnologies } from "./engine/career";

/** The career with one job picked and, if the visitor likes, one technology. */
export function useCareer() {
  const resume = useResume();
  const { projects } = useContentIndex();
  // Kept in the payload, so that the first client render draws the bars of the server's month.
  const today = useState("career-today", () => new Date().toISOString().slice(0, 7));
  const jobs = computed(() => careerOf(resume.value?.experience ?? [], today.value));
  const technologies = computed(() => topTechnologies(jobs.value, projects.value.map((p) => p.stack)));
  const technology = ref<string | null>(null);
  const pickedId = ref<string | null>(null);
  const picked = computed(() => jobs.value.find((j) => j.id === pickedId.value) ?? jobs.value[0]);
  /** "Senior Software Engineer III at Cox Communications, Inc." */
  const role = computed(() => {
    const present = jobs.value.find((j) => j.end === "present");
    return [resume.value?.header.title, present?.company].filter(Boolean).join(" at ");
  });
  const matches = computed(() => jobs.value.filter((j) => !technology.value || j.tech.includes(technology.value)));

  return {
    jobs, role, technologies, technology, picked, matches,
    pick: (id: string): void => void (pickedId.value = id),
    /** The same technology again takes the filter away. */
    filter: (name: string): void => void (technology.value = technology.value === name ? null : name),
  };
}

export type Career = ReturnType<typeof useCareer>;
