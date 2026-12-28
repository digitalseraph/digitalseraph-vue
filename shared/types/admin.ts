/** What the admin UI knows about its session: `csrf` goes in the x-csrf-token header of every write. */
export type AdminSessionInfo = { login: string; csrf: string };
