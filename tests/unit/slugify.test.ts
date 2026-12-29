import { describe, expect, it } from "vitest";
import { slugify } from "~/utils/admin/slugify";

describe("slugify", () => {
  it.each([
    ["Hello, World!", "hello-world"],
    ["Café déjà", "cafe-deja"],
    ["  Vue 3.5 -- what's new?  ", "vue-3-5-what-s-new"],
    ["İstanbul", "istanbul"],
    ["ﬁne", "fine"],
    ["---", ""],
    ["", ""],
    ["日本語", ""],
    ["🎉", ""],
  ])("%j is %j", (title, slug) => {
    expect(slugify(title)).toBe(slug);
  });

  it("cuts to 80 characters", () => {
    expect(slugify("a".repeat(200))).toBe("a".repeat(80));
  });

  it("leaves no hyphen where it cuts", () => {
    expect(slugify(`${"a".repeat(79)} bcd`)).toBe("a".repeat(79));
  });
});
