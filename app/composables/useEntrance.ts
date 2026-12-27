import { onMounted } from "vue";
import type { ThemeId } from "~/themes/ids";

/**
 * True on a theme's first mount in this page load, false on later client navigations.
 * `enter` is read once at setup so the SSR and first client render match; the theme is marked played after mount.
 */
export function useEntrance(themeId: ThemeId): { enter: Readonly<Ref<boolean>> } {
  const played = useState("entrance-played", () => ({}) as Partial<Record<ThemeId, boolean>>);
  const enter = ref(!played.value[themeId]);
  onMounted(() => {
    played.value = { ...played.value, [themeId]: true };
  });
  return { enter: readonly(enter) };
}
