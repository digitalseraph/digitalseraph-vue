import { defineEventHandler } from "h3";
import { endAdminSession } from "../../utils/adminSession";

// The guard has already checked the session and the CSRF token.
export default defineEventHandler((event) => {
  endAdminSession(event);
  return { ok: true };
});
