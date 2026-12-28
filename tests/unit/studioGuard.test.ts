// @vitest-environment node
import { describe, expect, it } from "vitest";
import { isSafeRedirect, isStudioPath, studioConfigProblem, type StudioAuth } from "../../server/utils/studioGuard";

const valid: StudioAuth = {
  sessionSecret: "dummy-session-secret-for-tests-0123456789",
  github: { clientId: "test-client-id", clientSecret: "test-client-secret", moderators: "moderator@example.com" },
  gitlab: { applicationId: "" },
  google: { clientId: "" },
  sso: { clientId: "" },
};
const github = (patch: Partial<StudioAuth["github"]>) => ({ ...valid, github: { ...valid.github, ...patch } });

describe("studioConfigProblem", () => {
  it("accepts a complete GitHub setup", () => {
    expect(studioConfigProblem(valid)).toBeNull();
  });

  it.each([
    ["empty moderators", github({ moderators: "" })],
    ["whitespace-only moderators", github({ moderators: " , ,  " })],
    ["unset moderators", github({ moderators: undefined })],
    ["client id without secret", github({ clientSecret: "" })],
    ["secret without client id", github({ clientId: "" })],
    ["a short session secret", { ...valid, sessionSecret: "too-short" }],
    ["no session secret", { ...valid, sessionSecret: "" }],
    ["no auth config at all", undefined],
    ["a GitLab provider as well", { ...valid, gitlab: { applicationId: "x" } }],
    ["a Google provider as well", { ...valid, google: { clientId: "x" } }],
    ["an SSO provider as well", { ...valid, sso: { clientId: "x" } }],
  ])("refuses %s", (_name, auth) => {
    expect(studioConfigProblem(auth)).toEqual(expect.any(String));
  });

  it("never puts a secret value in its reason", () => {
    const reason = studioConfigProblem({ ...valid, github: { ...valid.github, clientId: "" } });
    expect(reason).not.toContain("test-client-secret");
  });
});

describe("isSafeRedirect", () => {
  // Studio only ever sends window.location.pathname, and decodes the value a second time.
  it.each(["/", "/work/x", "/work/01-jump", "/writing/2026-03-12-first-post"])("accepts %s", (path) => {
    expect(isSafeRedirect(path)).toBe(true);
  });

  it.each(["//e.com", "/\\e.com", decodeURIComponent("/%5Ce.com"), "/\t/e.com", "https://e.com", "e.com", "",
    "/%5Cevil.example", "/%09/evil.example", "/%2F%2Fevil.example", "/writing?tag=a"])(
    "rejects %j",
    (path) => {
      expect(isSafeRedirect(path)).toBe(false);
    },
  );
});

describe("isStudioPath", () => {
  it.each(["/_studio", "/_studio/x", "/__nuxt_studio/auth/github"])("matches %s", (path) => {
    expect(isStudioPath(path)).toBe(true);
  });

  it.each(["/", "/_studio-app/v1/main.js", "/_studiox", "/work"])("ignores %s", (path) => {
    expect(isStudioPath(path)).toBe(false);
  });
});
