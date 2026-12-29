// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  MAX_BODY_MD,
  MAX_DATA_CHARS,
  baseQuerySchema,
  createBodySchema,
  previewBodySchema,
  publishBodySchema,
  saveDraftBodySchema,
} from "../../server/utils/adminBodies";

const save = { data: { title: "x" }, base: null, basePublishedAt: null };

describe("saveDraftBodySchema", () => {
  it("rejects unknown keys", () => {
    expect(saveDraftBodySchema.safeParse({ ...save, extra: 1 }).success).toBe(false);
  });

  it("rejects a bodyMd over 200000 characters", () => {
    expect(MAX_BODY_MD).toBe(200_000);
    expect(saveDraftBodySchema.safeParse({ ...save, bodyMd: "x".repeat(MAX_BODY_MD + 1) }).success).toBe(false);
    expect(saveDraftBodySchema.safeParse({ ...save, bodyMd: "x".repeat(MAX_BODY_MD) }).success).toBe(true);
  });

  it("rejects data over 200000 characters of JSON", () => {
    expect(MAX_DATA_CHARS).toBe(200_000);
    const big = { title: "x".repeat(MAX_DATA_CHARS) };
    expect(saveDraftBodySchema.safeParse({ ...save, data: big }).success).toBe(false);
    expect(saveDraftBodySchema.safeParse({ ...save, data: { title: "x".repeat(1000) } }).success).toBe(true);
  });

  it("accepts base null", () => {
    expect(saveDraftBodySchema.safeParse(save).success).toBe(true);
  });

  it("requires base and basePublishedAt", () => {
    expect(saveDraftBodySchema.safeParse({ data: {}, basePublishedAt: null }).success).toBe(false);
    expect(saveDraftBodySchema.safeParse({ data: {}, base: null }).success).toBe(false);
  });

  it("rejects data that is an array", () => {
    expect(saveDraftBodySchema.safeParse({ ...save, data: [] }).success).toBe(false);
  });

  it.each([-1, 1.5, "3", Number.MAX_SAFE_INTEGER + 2])("rejects base %s", (base) => {
    expect(saveDraftBodySchema.safeParse({ ...save, base }).success).toBe(false);
  });

  it("keeps what was typed: no trimming, no key sorting", () => {
    const data = { z: " a ", a: 1 };
    const parsed = saveDraftBodySchema.parse({ ...save, data, bodyMd: "  hi  \n" });
    expect(Object.keys(parsed.data)).toEqual(["z", "a"]);
    expect(parsed.data.z).toBe(" a ");
    expect(parsed.bodyMd).toBe("  hi  \n");
  });
});

describe("createBodySchema", () => {
  it("needs a title of 1 to 200 characters and no extra keys", () => {
    expect(createBodySchema.safeParse({ title: "Hi" }).success).toBe(true);
    expect(createBodySchema.safeParse({ title: "" }).success).toBe(false);
    expect(createBodySchema.safeParse({ title: "x".repeat(201) }).success).toBe(false);
    expect(createBodySchema.safeParse({ title: "Hi", slug: "x" }).success).toBe(false);
  });

  it("takes the author's date", () => {
    expect(createBodySchema.parse({ title: "Hi", today: "2028-02-29" })).toEqual({ title: "Hi", today: "2028-02-29" });
  });

  it.each(["2026-02-30", "2026-02-29", "2026-13-01", "2026-1-2", "20260102", "2026-01-02T00:00:00Z", " 2026-01-02", "", null, 20260102])(
    "refuses %j as the author's date",
    (today) => {
      expect(createBodySchema.safeParse({ title: "Hi", today }).success).toBe(false);
    },
  );
});

describe("previewBodySchema", () => {
  it("needs bodyMd and no extra keys", () => {
    expect(previewBodySchema.safeParse({ bodyMd: "" }).success).toBe(true);
    expect(previewBodySchema.safeParse({}).success).toBe(false);
    expect(previewBodySchema.safeParse({ bodyMd: "x", extra: 1 }).success).toBe(false);
  });
});

describe("publishBodySchema", () => {
  it("needs base: a non-negative integer or null", () => {
    expect(publishBodySchema.parse({ base: null })).toEqual({ base: null });
    expect(publishBodySchema.parse({ base: 0 })).toEqual({ base: 0 });
    for (const bad of [{}, { base: -1 }, { base: 1.2 }, { base: "1" }, { base: null, x: 1 }, null, []]) {
      expect(publishBodySchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe("baseQuerySchema", () => {
  it.each([
    ["null", null],
    ["0", 0],
    ["1798468632035", 1798468632035],
  ])("reads %s", (raw, expected) => {
    expect(baseQuerySchema.parse({ base: raw })).toEqual({ base: expected });
  });

  it.each([undefined, "", "-1", "1.5", "abc", "1e3", " 1", "99999999999999999999", ["1", "2"]])("rejects %s", (raw) => {
    expect(baseQuerySchema.safeParse({ base: raw }).success).toBe(false);
  });
});
