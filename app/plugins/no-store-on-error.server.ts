import { setResponseHeader } from "h3";
import { hasPayloadErrors, NO_STORE } from "~/utils/payloadErrors";

// useAsyncData keeps a failed read in the payload and the page still renders 200 (empty lists,
// an empty palette). Such a page must not become the edge cache's copy until the next publish.
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hooks.hook("app:rendered", ({ ssrContext }) => {
    if (ssrContext && hasPayloadErrors(ssrContext.payload)) setResponseHeader(ssrContext.event, "cache-control", NO_STORE);
  });
});
