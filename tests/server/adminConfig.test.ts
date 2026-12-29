// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readAdminConfig, type AdminEnv } from "../../server/utils/adminConfig";

const SECRET = "s".repeat(32);
const valid: AdminEnv = {
  ADMIN_GITHUB_CLIENT_ID: "id",
  ADMIN_GITHUB_CLIENT_SECRET: "client-secret-value",
  ADMIN_GITHUB_USER_ID: "123",
  ADMIN_GITHUB_MODERATORS: " A@x.com, ,b@y.com ",
  ADMIN_SESSION_SECRET: SECRET,
};

describe("readAdminConfig", () => {
  it("accepts a complete config", () => {
    const result = readAdminConfig(valid);
    expect(result).toEqual({
      ok: true,
      config: {
        clientId: "id",
        clientSecret: "client-secret-value",
        userId: 123,
        moderators: ["a@x.com", "b@y.com"],
        sessionSecret: SECRET,
      },
    });
  });

  it.each([
    ["undefined env", undefined, "GitHub client ID and secret must both be set"],
    ["missing client id", { ...valid, ADMIN_GITHUB_CLIENT_ID: undefined }, "GitHub client ID and secret must both be set"],
    ["missing client secret", { ...valid, ADMIN_GITHUB_CLIENT_SECRET: "" }, "GitHub client ID and secret must both be set"],
    ["user id 0", { ...valid, ADMIN_GITHUB_USER_ID: "0" }, "ADMIN_GITHUB_USER_ID must be a positive integer"],
    ["user id 12a", { ...valid, ADMIN_GITHUB_USER_ID: "12a" }, "ADMIN_GITHUB_USER_ID must be a positive integer"],
    ["user id -4", { ...valid, ADMIN_GITHUB_USER_ID: "-4" }, "ADMIN_GITHUB_USER_ID must be a positive integer"],
    ["user id missing", { ...valid, ADMIN_GITHUB_USER_ID: undefined }, "ADMIN_GITHUB_USER_ID must be a positive integer"],
    ["no moderators", { ...valid, ADMIN_GITHUB_MODERATORS: " , " }, "ADMIN_GITHUB_MODERATORS must list at least one email"],
    ["moderators missing", { ...valid, ADMIN_GITHUB_MODERATORS: undefined }, "ADMIN_GITHUB_MODERATORS must list at least one email"],
    ["short secret", { ...valid, ADMIN_SESSION_SECRET: "s".repeat(31) }, "ADMIN_SESSION_SECRET must be at least 32 characters"],
    ["blank client id", { ...valid, ADMIN_GITHUB_CLIENT_ID: "  " }, "GitHub client ID and secret must both be set"],
    ["blank client secret", { ...valid, ADMIN_GITHUB_CLIENT_SECRET: "\t\n" }, "GitHub client ID and secret must both be set"],
    ["blank secret", { ...valid, ADMIN_SESSION_SECRET: " ".repeat(32) }, "ADMIN_SESSION_SECRET must be at least 32 characters"],
    ["secret filled up with spaces", { ...valid, ADMIN_SESSION_SECRET: `${"s".repeat(31)}  ` }, "ADMIN_SESSION_SECRET must be at least 32 characters"],
    ["secret missing", { ...valid, ADMIN_SESSION_SECRET: undefined }, "ADMIN_SESSION_SECRET must be at least 32 characters"],
  ] as [string, AdminEnv | undefined, string][])("%s gives the exact problem", (_name, env, problem) => {
    expect(readAdminConfig(env)).toEqual({ ok: false, problem });
  });

  it("keeps the spaces around a value that it accepts", () => {
    const spaced = { ADMIN_GITHUB_CLIENT_ID: " id ", ADMIN_GITHUB_CLIENT_SECRET: "a b ", ADMIN_SESSION_SECRET: ` ${SECRET}\n` };
    expect(readAdminConfig({ ...valid, ...spaced })).toMatchObject({
      ok: true,
      config: { clientId: " id ", clientSecret: "a b ", sessionSecret: ` ${SECRET}\n` },
    });
  });

  it("never includes a value in the problem", () => {
    const shortSecret = "short-secret-value";
    const badId = "12a-bad-id";
    const messages = [
      readAdminConfig({ ...valid, ADMIN_SESSION_SECRET: shortSecret }),
      readAdminConfig({ ...valid, ADMIN_GITHUB_USER_ID: badId }),
    ].map((r) => (r.ok ? "" : r.problem));
    for (const message of messages) {
      expect(message).not.toContain(shortSecret);
      expect(message).not.toContain(badId);
      expect(message).not.toContain("client-secret-value");
    }
  });
});
