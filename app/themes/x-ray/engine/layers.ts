import type { ResumeItem } from "#shared/types/content";

export const LAYER_IDS = ["page", "components", "api", "data", "platform"] as const;
export type LayerId = (typeof LAYER_IDS)[number];

export const LAYERS: Readonly<Record<LayerId, { label: string; text: string }>> = {
  page: { label: "Page", text: "What you see. It works with a keyboard, a screen reader and a small phone." },
  components: { label: "Components", text: "What the page is built from, each part once." },
  api: { label: "API", text: "What the components ask, and what answers them." },
  data: { label: "Data", text: "What the answers are made of." },
  platform: { label: "Platform", text: "What all of it runs on, and how it gets there." },
};

/** Where a technology belongs; the first match counts. */
const BELONGS: readonly [LayerId, RegExp][] = [
  ["platform", /aws|azure|gcp|google|gke|kubernetes|docker|skaffold|ci\/cd|jenkins|actions|travis|vault|vagrant|nginx|linux|bash|git|cdk|cloud|devops/i],
  ["data", /sql|postgres|redis|elastic|database|search/i],
  ["components", /vue|react|angular|nuxt|next|pinia|storybook|ionic|cordova|jquery|tailwind|bootstrap|chart|vite\b|webpack/i],
  ["api", /php|laravel|lumen|symfony|yii|\.net|c#|node|express|ruby|rails|java\b|spring|api|authorize|graph|sequelize/i],
  ["page", /html|css|sass|javascript|typescript|adobe|seo/i],
];

/** Null for what is in no layer, such as an issue tracker. */
export function layerOf(technology: string): LayerId | null {
  return BELONGS.find(([, words]) => words.test(technology))?.[0] ?? null;
}

export function sortIntoLayers(technologies: readonly string[]): Record<LayerId, string[]> {
  const layers: Record<LayerId, string[]> = { page: [], components: [], api: [], data: [], platform: [] };
  for (const name of new Set(technologies)) {
    const layer = layerOf(name);
    if (layer) layers[layer].push(name);
  }
  return layers;
}

/** Everything the résumé lists as a skill, the ways of working left out. */
export function skillsOf(resume: ResumeItem | null | undefined): string[] {
  return (resume?.skills ?? []).filter(({ group }) => !/method/i.test(group)).flatMap(({ items }) => items);
}
