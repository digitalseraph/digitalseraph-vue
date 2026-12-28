// Marks <html> once the page has hydrated so e2e tests can wait on it instead of networkidle.
// The first suspense resolve, not app:mounted: async views are still hydrating at mount.
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hooks.hookOnce("app:suspense:resolve", () => {
    document.documentElement.setAttribute("data-hydrated", "");
  });
});
