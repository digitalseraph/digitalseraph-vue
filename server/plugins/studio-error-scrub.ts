import { isError, type H3Event } from "h3";
import { isStudioPath } from "../utils/studioGuard";

// nuxt-studio puts its OAuth config (client secret included), the token response and the
// query into error `data`, and Nuxt's error page echoes `data` and the request URL (with
// any OAuth code or state). For Studio routes, answer errors with a bare status instead.
const MESSAGES: Record<number, string> = {
  400: "Bad request",
  401: "Not authorized",
  403: "Not authorized",
  404: "Not found",
  503: "Studio unavailable",
};

export default defineNitroPlugin((nitroApp) => {
  // Nitro calls this hook synchronously just before its error handler, which returns early
  // once the response has ended. So this must stay synchronous: no await before end().
  nitroApp.hooks.hook("error", (error, { event }) => {
    if (!event || !isStudioPath(event.path.split("?")[0] ?? "")) return;
    const status = isError(error) ? error.statusCode : 500;
    respond(event, status, MESSAGES[status] ?? "Server error");
  });
});

function respond(event: H3Event, status: number, message: string) {
  const res = event.node.res;
  if (res.headersSent || res.writableEnded) return;
  res.statusCode = status;
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(message);
}
