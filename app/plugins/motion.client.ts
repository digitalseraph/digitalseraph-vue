import { useMotionStore } from "~/stores/motion";

// Read the reduced-motion preference only after hydration, so the first client
// render matches the server-rendered markup. app:mounted is too early: async views
// are still hydrating then. The first suspense resolve comes after the whole page.
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hooks.hookOnce("app:suspense:resolve", () => useMotionStore().init());
});
