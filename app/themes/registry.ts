import type { Component } from "vue";
import type { ThemeId } from "./ids";

export const VIEW_NAMES = [
  "layout",
  "home",
  "workIndex",
  "workDetail",
  "writingIndex",
  "post",
  "about",
  "contact",
  "resume",
  "error",
] as const;

export type ViewName = (typeof VIEW_NAMES)[number];
export type ViewLoader = () => Promise<{ default: Component }>;
type ThemeViews = Record<ThemeId, Partial<Record<ViewName, ViewLoader>>>;

// The hands-on themes share their inner pages; tokens and a "mark" make them each theme's own (app/themes/hands-on).
const HANDS_ON_PAGES: Partial<Record<ViewName, ViewLoader>> = {
  workIndex: () => import("./hands-on/views/WorkIndexView.vue"),
  workDetail: () => import("./hands-on/views/WorkDetailView.vue"),
  writingIndex: () => import("./hands-on/views/WritingIndexView.vue"),
  post: () => import("./hands-on/views/PostView.vue"),
  about: () => import("./hands-on/views/AboutView.vue"),
  contact: () => import("./hands-on/views/ContactView.vue"),
  resume: () => import("./hands-on/views/ResumeView.vue"),
};

// The portfolio themes share those too, with a work page of their own (app/themes/portfolio).
const PORTFOLIO_PAGES: typeof HANDS_ON_PAGES = {
  ...HANDS_ON_PAGES,
  workIndex: () => import("./portfolio/views/WorkIndexView.vue"),
};

// The default theme defines every view; the other themes override per view.
export const THEME_VIEWS: Readonly<ThemeViews> = {
  default: {
    layout: () => import("./default/views/LayoutView.vue"),
    home: () => import("./default/views/HomeView.vue"),
    workIndex: () => import("./default/views/WorkIndexView.vue"),
    workDetail: () => import("./default/views/WorkDetailView.vue"),
    writingIndex: () => import("./default/views/WritingIndexView.vue"),
    post: () => import("./default/views/PostView.vue"),
    about: () => import("./default/views/AboutView.vue"),
    contact: () => import("./default/views/ContactView.vue"),
    resume: () => import("./default/views/ResumeView.vue"),
    error: () => import("./default/views/ErrorView.vue"),
  },
  "living-type": {
    layout: () => import("./living-type/views/LayoutView.vue"),
    home: () => import("./living-type/views/HomeView.vue"),
    workIndex: () => import("./living-type/views/WorkIndexView.vue"),
    workDetail: () => import("./living-type/views/WorkDetailView.vue"),
    writingIndex: () => import("./living-type/views/WritingIndexView.vue"),
    post: () => import("./living-type/views/PostView.vue"),
    about: () => import("./living-type/views/AboutView.vue"),
    contact: () => import("./living-type/views/ContactView.vue"),
    resume: () => import("./living-type/views/ResumeView.vue"),
    error: () => import("./living-type/views/ErrorView.vue"),
  },
  "departures-board": {
    layout: () => import("./departures-board/views/LayoutView.vue"),
    home: () => import("./departures-board/views/HomeView.vue"),
    workIndex: () => import("./departures-board/views/WorkIndexView.vue"),
    workDetail: () => import("./departures-board/views/WorkDetailView.vue"),
    writingIndex: () => import("./departures-board/views/WritingIndexView.vue"),
    post: () => import("./departures-board/views/PostView.vue"),
    about: () => import("./departures-board/views/AboutView.vue"),
    contact: () => import("./departures-board/views/ContactView.vue"),
    resume: () => import("./departures-board/views/ResumeView.vue"),
    error: () => import("./departures-board/views/ErrorView.vue"),
  },
  "live-system": {
    ...HANDS_ON_PAGES,
    layout: () => import("./live-system/views/LayoutView.vue"),
    home: () => import("./live-system/views/HomeView.vue"),
    error: () => import("./live-system/views/ErrorView.vue"),
  },
  "x-ray": {
    ...HANDS_ON_PAGES,
    layout: () => import("./x-ray/views/LayoutView.vue"),
    home: () => import("./x-ray/views/HomeView.vue"),
    error: () => import("./x-ray/views/ErrorView.vue"),
  },
  "bug-hunt": {
    ...HANDS_ON_PAGES,
    layout: () => import("./bug-hunt/views/LayoutView.vue"),
    home: () => import("./bug-hunt/views/HomeView.vue"),
    error: () => import("./bug-hunt/views/ErrorView.vue"),
  },
  query: {
    ...HANDS_ON_PAGES,
    layout: () => import("./query/views/LayoutView.vue"),
    home: () => import("./query/views/HomeView.vue"),
    error: () => import("./query/views/ErrorView.vue"),
  },
  portrait: {
    ...PORTFOLIO_PAGES,
    layout: () => import("./portrait/views/LayoutView.vue"),
    home: () => import("./portrait/views/HomeView.vue"),
    error: () => import("./portrait/views/ErrorView.vue"),
  },
  profile: {
    ...PORTFOLIO_PAGES,
    layout: () => import("./profile/views/LayoutView.vue"),
    home: () => import("./profile/views/HomeView.vue"),
    error: () => import("./profile/views/ErrorView.vue"),
  },
  "one-screen": {
    ...PORTFOLIO_PAGES,
    layout: () => import("./one-screen/views/LayoutView.vue"),
    home: () => import("./one-screen/views/HomeView.vue"),
    error: () => import("./one-screen/views/ErrorView.vue"),
  },
  reading: {
    ...PORTFOLIO_PAGES,
    layout: () => import("./reading/views/LayoutView.vue"),
    home: () => import("./reading/views/HomeView.vue"),
    error: () => import("./reading/views/ErrorView.vue"),
  },
};

/**
 * How long a theme may take to load, so a hung request ends. The page is not hidden for that long:
 * the head script's failsafe (THEME_FAILSAFE_MS) shows it much earlier.
 */
const THEME_LOAD_TIMEOUT_MS = 30_000;

let views: Readonly<ThemeViews> = THEME_VIEWS;

/** Test-only: swap the registry (null restores it). */
export function __setThemeViewsForTest(next: ThemeViews | null) {
  if (!import.meta.env.TEST) throw new Error("__setThemeViewsForTest is test-only");
  views = next ?? THEME_VIEWS;
}

/** The theme's loader for a view, else the default theme's. */
export function viewLoader(theme: ThemeId, view: ViewName): ViewLoader {
  const loader = views[theme][view] ?? views.default[view];
  if (!loader) throw new Error(`No view "${view}" registered for theme "${theme}" or default`);
  return loader;
}

/** True once every view the theme defines has loaded; false on timeout or a failed load. Never rejects. */
export async function preloadTheme(theme: ThemeId, timeoutMs = THEME_LOAD_TIMEOUT_MS): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), timeoutMs);
  });
  const loaded = Promise.all(Object.values(views[theme]).map((load) => Promise.resolve().then(load))).then(
    () => true,
    () => false,
  );
  try {
    return await Promise.race([loaded, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
