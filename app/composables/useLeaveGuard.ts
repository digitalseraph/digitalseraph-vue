import { onBeforeUnmount } from "vue";

/** Asks `mayLeave` before the app goes to another page. The browser itself asks before it closes or loads one. */
export function useLeaveGuard(mayLeave: () => Promise<boolean>): void {
  const remove = useRouter().beforeEach((to, from) => to.path === from.path || mayLeave());
  onBeforeUnmount(remove);
}
