// Marks <html> once the app has mounted so e2e tests can wait on it instead of networkidle.
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook("app:mounted", () => {
    document.documentElement.setAttribute("data-hydrated", "");
  });
});
