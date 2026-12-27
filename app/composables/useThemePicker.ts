import { computed } from "vue";
import { useThemeStore } from "~/stores/theme";
import { THEME_IDS, THEME_LABELS, type ThemeId } from "~/themes/ids";

export interface ThemeOption {
  id: ThemeId | null;
  label: string;
  selected: boolean;
}

// Shared by the picker menu and the command palette so both list the same choices.
export function useThemePicker() {
  const store = useThemeStore();

  const options = computed<ThemeOption[]>(() => [
    ...THEME_IDS.map((id) => ({ id, label: THEME_LABELS[id], selected: store.chosen === id })),
    { id: null, label: "Use site default", selected: store.chosen === null },
  ]);

  function choose(id: ThemeId | null) {
    return store.switchTheme(id);
  }

  return { options, choose };
}
