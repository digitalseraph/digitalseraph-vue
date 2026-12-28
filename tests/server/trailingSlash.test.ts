// @vitest-environment node
import { describe, expect, it } from "vitest";
import { trailingSlashRedirect } from "../../server/utils/trailingSlash";

describe("trailingSlashRedirect", () => {
  it.each([
    ["/writing/", "/writing"],
    ["/work/01-jump/", "/work/01-jump"],
    ["/writing//", "/writing"],
    ["/writing/?tag=vue", "/writing?tag=vue"],
  ])("redirects %s to %s", (path, location) => {
    expect(trailingSlashRedirect("GET", path)).toBe(location);
  });

  it("redirects HEAD as well", () => {
    expect(trailingSlashRedirect("HEAD", "/writing/")).toBe("/writing");
  });

  it.each(["/", "/?x=1", "/writing", "/writing?next=/a/", "/work/01-jump"])("leaves %s alone", (path) => {
    expect(trailingSlashRedirect("GET", path)).toBeNull();
  });

  // A 301 turns a POST into a GET, so only safe methods are redirected.
  it("leaves a POST alone", () => {
    expect(trailingSlashRedirect("POST", "/writing/")).toBeNull();
  });

  // Stripping the slash from //evil.com/ would give a protocol-relative Location (an open redirect).
  it.each(["//evil.com/", "/\\evil.com/", "///evil.com/"])("never redirects %s off the site", (path) => {
    expect(trailingSlashRedirect("GET", path)).toBeNull();
  });

  // h3 decodes %09 to a tab, and browsers strip tabs and newlines from a URL: /<tab>/evil.com is //evil.com.
  it.each([
    ["a tab", "/\t/evil.com/"],
    ["a newline", "/\n/evil.com/"],
    ["a carriage return", "/\r/evil.com/"],
    ["a null byte", "/\0/evil.com/"],
    ["a later tab", "/writing/a\tb/"],
    ["a later delete character", "/writing/a\x7fb/"],
  ])("never redirects a path with %s", (_name, path) => {
    expect(trailingSlashRedirect("GET", path)).toBeNull();
  });

  it("keeps every redirect on the site, whatever character follows the first slash", () => {
    const site = "https://digitalseraph.com";
    const offSite = Array.from({ length: 0x10000 }, (_, code) => String.fromCharCode(code)).filter((char) => {
      const location = trailingSlashRedirect("GET", `/${char}/evil.com/`);
      return location !== null && new URL(location, site).origin !== site;
    });
    expect(offSite).toEqual([]);
  });
});
