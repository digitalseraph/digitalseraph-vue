import { reactive } from "vue";
import { describe, expect, it } from "vitest";
import { aboutSchema, resumeSchema, workSchema } from "#shared/schemas";
import { asList, asRecord, moveItem, parseNumber, withField } from "~/utils/admin/formValues";
import { describeSchema, type FieldNode } from "~/utils/admin/schemaFields";

const node = (fields: FieldNode[], key: string) => fields.find((f) => f.key === key)!;
const work = describeSchema(workSchema);
const about = describeSchema(aboutSchema);
const experience = node(describeSchema(resumeSchema), "experience").fields!;

describe("withField", () => {
  it("returns a new object and leaves the old one alone", () => {
    const before = { title: "a", role: "b" };
    expect(withField(before, node(work, "title"), "c")).toEqual({ title: "c", role: "b" });
    expect(before).toEqual({ title: "a", role: "b" });
  });

  it("keeps unchanged parts as the same plain objects, also from a reactive proxy", () => {
    const stack = ["Vue"];
    const next = withField(reactive({ title: "a", stack }), node(work, "title"), "b");
    expect(next.stack).toBe(stack);
    expect(() => structuredClone(next)).not.toThrow();
    expect(withField(reactive({ cover: "a", stack }), node(work, "cover"), "").stack).toBe(stack);
  });

  it("keeps an emptied required text as an empty string", () => {
    expect(withField({ title: "a" }, node(work, "title"), "")).toStrictEqual({ title: "" });
  });

  it("leaves out an emptied optional text and any unset value", () => {
    expect(withField({ title: "a", cover: "/x.png" }, node(work, "cover"), "")).toStrictEqual({ title: "a" });
    expect(withField({ title: "a", year: 2024 }, node(work, "year"), undefined)).toStrictEqual({ title: "a" });
  });

  it("leaves out an optional object with nothing filled in, and keeps one that is half filled", () => {
    const portrait = node(about, "portrait");
    expect(withField({ title: "a" }, portrait, { src: "", alt: "" })).toStrictEqual({ title: "a" });
    expect(withField({ title: "a" }, portrait, { src: "/x", alt: "" })).toStrictEqual({
      title: "a",
      portrait: { src: "/x", alt: "" },
    });
    expect(withField({ title: "a" }, node(work, "links"), {})).toStrictEqual({ title: "a" });
  });

  it("counts an unticked box and an empty list as nothing filled in", () => {
    const job: FieldNode = { ...node(work, "links"), key: "job", fields: experience };
    const blank = { role: "", bullets: [], freelance: false };
    expect(withField({}, job, blank)).toStrictEqual({});
    expect(withField({}, job, { ...blank, freelance: true })).toStrictEqual({ job: { ...blank, freelance: true } });
    expect(withField({}, job, { ...blank, bullets: [""] })).toStrictEqual({ job: { ...blank, bullets: [""] } });
  });

  it("keeps an optional boolean and an empty list", () => {
    expect(withField({}, node(experience, "freelance"), false)).toStrictEqual({ freelance: false });
    expect(withField({}, { ...node(work, "stack"), optional: true }, [])).toStrictEqual({ stack: [] });
  });
});

describe("asRecord and asList", () => {
  it("read anything else as empty, so a broken draft still opens", () => {
    expect([undefined, null, "text", 3, ["a"]].map(asRecord)).toEqual([{}, {}, {}, {}, {}]);
    expect([undefined, null, "text", { 0: "a" }].map(asList)).toEqual([[], [], [], []]);
    expect(asRecord({ a: 1 })).toEqual({ a: 1 });
    expect(asList(["a"])).toEqual(["a"]);
  });
});

describe("moveItem", () => {
  it.each([
    [0, 2, ["b", "c", "a"]],
    [2, 0, ["c", "a", "b"]],
    [1, 2, ["a", "c", "b"]],
  ])("moves %i to %i in a new list", (from, to, expected) => {
    const list = ["a", "b", "c"];
    expect(moveItem(list, from, to)).toEqual(expected);
    expect(list).toEqual(["a", "b", "c"]);
  });
});

describe("parseNumber", () => {
  it.each([
    ["2024", 2024],
    [" 2024 ", 2024],
    ["-1.5", -1.5],
    ["007", 7],
    ["", undefined],
    ["  ", undefined],
    ["20x4", "20x4"],
    ["1.", "1."],
    ["0x10", "0x10"],
    ["1e3", "1e3"],
  ])("%j is %j", (text, value) => {
    expect(parseNumber(text)).toBe(value);
  });
});
