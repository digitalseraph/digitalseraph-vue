// @vitest-environment node
import { describe, expect, it } from "vitest";
import { adminArea, normalizePath, safeAdminRedirect } from "../../server/utils/adminPaths";

describe("adminArea", () => {
  it.each(["/admin", "/admin/work/x", "/ADMIN", "//admin", "/Admin/About", "/admin%2Fwork"])("%s is a page", (path) => {
    expect(adminArea(path)).toBe("page");
  });

  it.each(["/api/admin/items", "/api/Admin/items", "/api//admin/x", "/api/admin"])("%s is api", (path) => {
    expect(adminArea(path)).toBe("api");
  });

  it("/admin/auth/callback is auth", () => {
    expect(adminArea("/admin/auth/callback")).toBe("auth");
  });

  it.each(["/", "/administrator", "/work/admin", "/api/content/site"])("%s is not admin", (path) => {
    expect(adminArea(path)).toBeNull();
  });

  it("fails closed when an admin path does not decode", () => {
    expect(adminArea("/admin/%E0%A4%A")).toBe("page");
    expect(adminArea("/api/admin/%E0%A4%A")).toBe("api");
    expect(adminArea("/work/%E0%A4%A")).toBeNull();
  });
});

describe("normalizePath", () => {
  it("decodes, collapses slashes, lowercases and drops the query", () => {
    expect(normalizePath("//Admin%2FWork?x=1")).toBe("/admin/work");
  });

  it("is undefined when it does not decode", () => {
    expect(normalizePath("/%E0%A4%A")).toBeUndefined();
  });
});

describe("safeAdminRedirect", () => {
  it("accepts an admin path", () => {
    expect(safeAdminRedirect("/admin/writing/2026-01-01-hello")).toBe("/admin/writing/2026-01-01-hello");
  });

  it.each(["//evil.com", "/admin/../x", "https://x", "/admin?x=1", "/\\evil", 42])("rejects %s", (value) => {
    expect(safeAdminRedirect(value)).toBe("/admin");
  });
});
