import { useMotionStore } from "~/stores/motion";

// Read the reduced-motion preference only after hydration, so the first client
// render matches the server-rendered markup.
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook("app:mounted", () => useMotionStore().init());
});
