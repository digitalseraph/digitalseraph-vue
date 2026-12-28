import { createError, defineEventHandler } from "h3";
import type { AdminSessionInfo } from "../../../shared/types/admin";

export default defineEventHandler((event): AdminSessionInfo => {
  const session = event.context.adminSession;
  if (!session) throw createError({ statusCode: 401, statusMessage: "Unauthorized" });
  return { login: session.login, csrf: session.csrf };
});
