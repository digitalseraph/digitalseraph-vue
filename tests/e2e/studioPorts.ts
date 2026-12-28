// Ports of the misconfigured `wrangler dev` servers the Studio guard tests run against.
// Each one loads tests/e2e/studio-env/<name>.env; the main Worker server uses valid.env.
export const MISCONFIGURED_STUDIO_PORTS = {
  "moderators-missing": 3201,
  "client-id-missing": 3202,
  "session-secret-missing": 3203,
} as const;
