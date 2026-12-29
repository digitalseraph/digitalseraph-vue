import { nextTick, ref, toRaw, watch } from "vue";
import { moveItem } from "~/utils/admin/formValues";

type AdminListOptions = {
  items: () => unknown[];
  /** What one item is called, for the announcements: "Bullet". */
  itemName: () => string;
  change: (items: unknown[]) => void;
};

let lastKey = 0;

/**
 * A stable key for each item, kept beside the data. The items have no ids of their own, and an index
 * would leave the focus and the typed text behind on a move.
 */
function useItemKeys(count: () => number) {
  const newKeys = (length: number) => Array.from({ length }, () => ++lastKey);
  const keys = ref(newKeys(count()));
  watch(count, (length) => {
    keys.value = [...keys.value.slice(0, length), ...newKeys(Math.max(0, length - keys.value.length))];
  });
  return keys;
}

/** Adding, removing and moving the items of a form list, with the focus and the announcement each one needs. */
export function useAdminList({ items, itemName, change }: AdminListOptions) {
  const listEl = ref<HTMLElement | null>(null);
  const addButton = ref<HTMLButtonElement | null>(null);
  const announcement = ref("");
  /** For the copies: a reactive array would hand out its items as proxies. */
  const rawItems = () => toRaw(items());

  const keys = useItemKeys(() => items().length);

  async function focusIn(index: number, selector: string) {
    await nextTick();
    const target = listEl.value?.children[index]?.querySelector<HTMLElement>(selector) ?? addButton.value;
    target?.focus();
  }
  const focusHandle = (index: number) => focusIn(index, "[data-handle]");

  function add(value: unknown) {
    const index = items().length;
    change([...rawItems(), value]);
    return focusIn(index, "input, textarea, select");
  }

  function update(index: number, value: unknown) {
    change(rawItems().with(index, value));
  }

  function remove(index: number) {
    const left = items().length - 1;
    keys.value = keys.value.toSpliced(index, 1);
    change(rawItems().toSpliced(index, 1));
    announcement.value = `${itemName()} ${index + 1} removed, ${left} left`;
    return focusHandle(Math.min(index, left - 1));
  }

  function move(from: number, to: number) {
    const count = items().length;
    if (from === to || Math.min(from, to) < 0 || Math.max(from, to) >= count) return;
    keys.value = moveItem(keys.value, from, to);
    change(moveItem(rawItems(), from, to));
    announcement.value = `${itemName()} moved to position ${to + 1} of ${count}`;
    return focusHandle(to);
  }

  return { listEl, addButton, announcement, keys, add, update, remove, move };
}
