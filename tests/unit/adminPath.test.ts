import { describe, expect, it } from "vitest";
import { isAdminPath, isPreviewPath } from "~/utils/admin/adminPath";
import { adminArea } from "../../server/utils/adminPaths";

describe("isAdminPath", () => {
  it.each(["/admin", "/admin/work/x", "/ADMIN", "//admin/"])("%s is admin", (path) => {
    expect(isAdminPath(path)).toBe(true);
  });

  it.each(["/", "/administrator", "/work/admin"])("%s is not", (path) => {
    expect(isAdminPath(path)).toBe(false);
  });
});

describe("isPreviewPath", () => {
  it.each(["/admin/preview", "/Admin//preview", "/admin/preview/"])("%s is the preview", (path) => {
    expect(isPreviewPath(path)).toBe(true);
  });

  it.each(["/admin", "/admin/previews", "/admin/preview/x", "/preview"])("%s is not", (path) => {
    expect(isPreviewPath(path)).toBe(false);
  });
});

// The app decides what renders outside the themes, the server what needs a session. If they
// disagree, an admin page renders in a theme or a public page loses its layout.
describe("isAdminPath agrees with the server's adminArea", () => {
  const PATHS = [
    "/",
    "/admin",
    "/admin/",
    "/ADMIN",
    "//admin",
    "//admin//work///x",
    "/Admin/Work/x",
    "/admin/auth/login",
    "/admin/preview",
    "/%61dmin",
    "/%2561dmin",
    "/admin%2Fwork",
    "/admin%252Fwork",
    "/admin%23x",
    "/admin%3Fx",
    "/admin%20",
    "/admin/%E0%A4%A",
    "/ADMIN//%E0%A4%A",
    "/work/%E0%A4%A",
    "/admin/../work",
    "/x/../admin",
    "/admin?x=1",
    "/administrator",
    "/admin-notes",
    "/admin.html",
    "/work/admin",
    "/api/admin",
    "/api/admin/items",
  ];

  it.each(PATHS)("%s", (path) => {
    const area = adminArea(path);
    expect(isAdminPath(path)).toBe(area === "page" || area === "auth");
  });
});
