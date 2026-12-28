import { defineEventHandler, sendRedirect, setResponseHeaders } from "h3";
import { ADMIN_HEADERS, adminArea } from "../utils/adminPaths";
import { trailingSlashRedirect } from "../utils/trailingSlash";

// One URL per page: runs before 10.edge-cache.ts, so /writing/ is never rendered or stored under its own key.
export default defineEventHandler((event) => {
  const location = trailingSlashRedirect(event.method, event.path);
  if (!location) return;
  // The admin guard runs later, so its headers are set here for this redirect.
  if (adminArea(event.path)) setResponseHeaders(event, ADMIN_HEADERS);
  return sendRedirect(event, location, 301);
});
