/** What stands beside a project: a drawing of the product, and what came of the work. Both from its case study. */
export type Drawing = "short-link" | "environments" | "console" | "booking" | "planner";

export interface Showcase {
  drawing: Drawing;
  /** For screen readers. */
  alt: string;
  result: string;
  detail: string;
}

const SHOWCASES: Readonly<Record<string, Showcase>> = {
  "01-jump": {
    drawing: "short-link", alt: "Illustration: a short link with its QR code and a chart of its visits",
    result: "Vue 2 to Vue 3", detail: "with the first complete test suite",
  },
  "02-thrivee": {
    drawing: "environments", alt: "Illustration: three locked environments, with an approval before production",
    result: "4 months", detail: "from nothing to a complete AWS setup for health data",
  },
  "03-gofan": {
    drawing: "console", alt: "Illustration: the console menu of the development container",
    result: "Under 1 minute", detail: "to start the full stack. Before, setup took weeks",
  },
  "04-trpz": {
    drawing: "booking", alt: "Illustration: booking a trip and paying by card",
    result: "Prototype to production", detail: "with real card payments",
  },
  "05-editorial": {
    drawing: "planner", alt: "Illustration: articles planned by section and issue",
    result: "$9,600 a year", detail: "saved by replacing a rented tool",
  },
};

export const showcaseOf = (slug: string): Showcase | null => SHOWCASES[slug] ?? null;
