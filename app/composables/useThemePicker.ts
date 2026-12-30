import { computed } from "vue";
import { useThemeStore } from "~/stores/theme";
import { THEME_LABELS, type ThemeId } from "~/themes/ids";

export interface ThemeOption {
  id: ThemeId | null;
  label: string;
  selected: boolean;
}

// Shared by the picker menu and the command palette so both list the same choices.
export function useThemePicker() {
  const store = useThemeStore();

  const options = computed<ThemeOption[]>(() => [
    ...store.offered.map((id) => ({ id, label: THEME_LABELS[id], selected: store.chosen === id })),
    { id: null, label: "Use site default", selected: store.chosen === null },
  ]);

  /** False when the site offers its own theme only: then there is nothing to pick. */
  const hasChoice = computed(() => store.offered.length > 1);

  function choose(id: ThemeId | null) {
    return store.switchTheme(id);
  }

  return { options, hasChoice, choose };
}
