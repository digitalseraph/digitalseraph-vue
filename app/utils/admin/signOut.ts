import type { AdminSessionInfo } from "#shared/types/admin";

const isSignedOut = (error: unknown): boolean => (error as { statusCode?: number } | null)?.statusCode === 401;

/**
 * Ends the session, then loads the public site: /admin would start a new sign-in at once.
 * Throws when the session may still be open.
 */
export async function signOut(): Promise<void> {
  try {
    const { csrf } = await $fetch<AdminSessionInfo>("/api/admin/session");
    await $fetch("/api/admin/logout", { method: "POST", headers: { "x-csrf-token": csrf } });
  } catch (error) {
    if (!isSignedOut(error)) throw error;
  }
  window.location.assign("/");
}
