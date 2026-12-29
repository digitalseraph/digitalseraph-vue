// The Worker that is deployed: Nitro's build, with one answer changed on its way out.
import nitro from "../.output/server/index.mjs";

const BUILD_FILES = "/_nuxt/";

/**
 * public/_headers marks every build file as immutable for a year, and Cloudflare sends that with a 404 too. While
 * a deploy spreads, a page can ask for a file that is not everywhere yet: a browser that kept the 404 would have
 * a broken page long after the file is there. Nitro answers these requests before any middleware runs.
 */
async function handleFetch(request, env, context) {
  const response = await nitro.fetch(request, env, context);
  if (response.status !== 404 || !new URL(request.url).pathname.startsWith(BUILD_FILES)) return response;
  const headers = new Headers(response.headers);
  headers.set("cache-control", "no-store");
  return new Response(response.body, { status: 404, headers });
}

export default { ...nitro, fetch: handleFetch };
