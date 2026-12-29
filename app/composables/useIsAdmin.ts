import { isAdminPath } from "~/utils/admin/adminPath";

/** True on an admin page. Fixed for a page load: links between the admin and the public site are full page loads. */
export function useIsAdmin(): boolean {
  // In the browser the route is still "/" when the first page fails to load, so read the address.
  // On the server the request URL is Nuxt's own /__nuxt_error while it renders an error, so read the route.
  return isAdminPath(import.meta.client ? useRequestURL().pathname : useRoute().path);
}
