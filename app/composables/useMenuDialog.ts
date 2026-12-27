import { ref, watch, onBeforeUnmount, nextTick } from "vue";

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Behaviour shared by the themes' mobile menu dialogs: focus the first link on open, trap Tab, close on
 * Escape / route change / reaching the desktop breakpoint, lock page scroll, and return focus on close.
 * Bind `ref="panel"` and `:id="panelId"` on the dialog element.
 */
export function useMenuDialog(open: () => boolean, close: () => void) {
  const route = useRoute();
  const panel = ref<HTMLElement | null>(null);
  const panelId = useId();
  // Right after a theme swap, while an async page view is still loading, Vue has not set the template
  // ref yet (it waits for the pending Suspense), so fall back to the dialog's id.
  const panelEl = () => panel.value ?? document.getElementById(panelId);
  let previousFocus: HTMLElement | null = null;

  function onKey(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    const dialog = panelEl();
    if (e.key !== "Tab" || !dialog) return;
    // Keep Tab inside the dialog: wrap at either end.
    const items = dialog.querySelectorAll<HTMLElement>(FOCUSABLE);
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  }

  // The menu is a narrow-screen layout; close it (releasing the scroll lock) once the full nav shows.
  const wide = typeof window !== "undefined" ? window.matchMedia?.("(min-width: 768px)") : null;
  function onWide(e: MediaQueryListEvent) {
    if (e.matches) close();
  }

  function release() {
    document.documentElement.style.overflow = "";
    window.removeEventListener("keydown", onKey);
    wide?.removeEventListener("change", onWide);
  }

  watch(open, async (isOpen) => {
    if (isOpen) {
      previousFocus = document.activeElement as HTMLElement | null;
      document.documentElement.style.overflow = "hidden";
      window.addEventListener("keydown", onKey);
      wide?.addEventListener("change", onWide);
      await nextTick();
      panelEl()?.querySelector<HTMLElement>("a[href]")?.focus();
    } else {
      release();
      previousFocus?.focus?.();
    }
  });

  // Close on any route change.
  watch(() => route.fullPath, () => open() && close());

  onBeforeUnmount(release);

  return { panel, panelId };
}
