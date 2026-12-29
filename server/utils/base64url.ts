const TOKEN_BYTES = 32;

/** Web APIs only (no Buffer). */
export const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** 32 random bytes as 43 base64url characters. */
export const randomToken = (): string => base64url(crypto.getRandomValues(new Uint8Array(TOKEN_BYTES)));
