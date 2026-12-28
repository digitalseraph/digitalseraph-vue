import { defineEventHandler, sendRedirect } from "h3";
import { trailingSlashRedirect } from "../utils/trailingSlash";

// One URL per page: runs before 10.edge-cache.ts, so /writing/ is never rendered or stored under its own key.
export default defineEventHandler((event) => {
  const location = trailingSlashRedirect(event.method, event.path);
  if (location) return sendRedirect(event, location, 301);
});
