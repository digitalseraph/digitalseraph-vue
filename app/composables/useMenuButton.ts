import { ref, nextTick, onBeforeUnmount, toValue, type MaybeRefOrGetter } from "vue";

/**
 * Menu button behaviour: open/close state, roving focus and keyboard handling.
 * The caller owns the markup and the item-activation keys (Enter, Space).
 * Pattern: https://www.w3.org/WAI/ARIA/apg/patterns/menu-button/
 */
export function useMenuButton(count: MaybeRefOrGetter<number>) {
  const open = ref(false);
  const root = ref<HTMLElement | null>(null);
  const button = ref<HTMLButtonElement | null>(null);
  const itemEls = ref<HTMLElement[]>([]);

  function focusItem(index: number) {
    const n = toValue(count);
    itemEls.value[(index + n) % n]?.focus();
  }

  function onDocPointer(e: Event) {
    if (root.value && !root.value.contains(e.target as Node)) close(false);
  }

  async function openMenu(focusIndex = 0) {
    open.value = true;
    document.addEventListener("pointerdown", onDocPointer);
    await nextTick();
    focusItem(focusIndex);
  }

  // Right after a theme swap, while an async page view is still loading, the template refs are not
  // set yet (Vue defers them until the pending Suspense resolves). Fall back to the trigger beside the
  // menu that `from` (the focused item) sits in.
  function focusButton(from?: Element | null) {
    if (button.value?.isConnected) return button.value.focus();
    const scope = root.value ?? from?.closest('[role="menu"]')?.parentElement;
    scope?.querySelector<HTMLElement>("[aria-haspopup]")?.focus();
  }

  /** `from` is the element that asked to close; used to find the trigger when the refs are not set. */
  function close(returnFocus: boolean, from?: Element | null) {
    open.value = false;
    document.removeEventListener("pointerdown", onDocPointer);
    if (returnFocus) focusButton(from);
  }

  function onButtonKey(e: KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openMenu(0);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      openMenu(toValue(count) - 1);
    }
  }

  function onItemKey(e: KeyboardEvent, index: number) {
    const moves: Record<string, number> = {
      ArrowDown: index + 1,
      ArrowUp: index - 1,
      Home: 0,
      End: toValue(count) - 1,
    };
    if (e.key in moves) {
      e.preventDefault();
      focusItem(moves[e.key]!);
    } else if (e.key === "Escape") {
      e.preventDefault();
      // Keep the mobile nav dialog's window-level Escape handler from also closing it.
      e.stopPropagation();
      close(true, e.currentTarget as Element | null);
    } else if (e.key === "Tab") {
      close(false);
    }
  }

  onBeforeUnmount(() => document.removeEventListener("pointerdown", onDocPointer));

  return { open, root, button, itemEls, openMenu, close, onButtonKey, onItemKey };
}
