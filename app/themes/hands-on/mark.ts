import type { Component, InjectionKey } from "vue";
import type { ViewName } from "~/themes/registry";

/** What a theme's mark is told about the page it stands on. */
export interface MarkProps {
  page: ViewName;
  /** The technologies of the project. */
  stack?: string[];
  /** The project's address part, such as "01-jump". */
  slug?: string;
}

/** The interactive piece that a theme puts beside the title of its inner pages. Its LayoutView provides it. */
export const MARK: InjectionKey<Component> = Symbol("hands-on mark");
