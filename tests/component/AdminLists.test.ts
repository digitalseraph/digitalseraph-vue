// @vitest-environment nuxt
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { mountAdminForm, type Data } from "./mountAdminForm";

const WORK = { title: "Alpha", year: 2024, role: "Engineer", stack: ["a", "b", "c"], featured: true, summary: "s" };
const RESUME: Data = parse(readFileSync("tests/fixtures/content/resume.yml", "utf8"));
const [JOB] = RESUME.experience as Data[];
const JOBS = {
  ...RESUME,
  experience: [
    { ...JOB, role: "First", bullets: ["1a", "1b"] },
    { ...JOB, role: "Second", bullets: ["2a", "2b"] },
  ],
};

let form: Awaited<ReturnType<typeof mountAdminForm>>;
afterEach(() => form.wrapper.unmount());

const stack = () => form.last()?.stack;
const jobs = () => (form.last()?.experience as Data[]).map((job) => job.role);
const focused = () => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.textContent?.trim();
const status = (within: Element = form.wrapper.element) =>
  [...within.querySelectorAll("[role=status]")].map((s) => s.textContent?.trim()).filter(Boolean);
/** The group of one item of an object list. */
const group = (name: string) => {
  const found = [...form.wrapper.element.querySelectorAll("[role=group]")].find((g) => {
    const label = document.getElementById(g.getAttribute("aria-labelledby") ?? "");
    return label?.textContent?.trim() === name;
  });
  if (!found) throw new Error(`no group ${name}`);
  return found;
};
const key = async (element: Element, name: string) => {
  const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });
  element.dispatchEvent(event);
  await form.wrapper.vm.$nextTick();
  await form.wrapper.vm.$nextTick();
  return event;
};
const drag = async (element: Element, name: "dragstart" | "dragover" | "drop" | "dragend") => {
  const event = new Event(name, { bubbles: true, cancelable: true });
  element.dispatchEvent(event);
  await form.wrapper.vm.$nextTick();
  await form.wrapper.vm.$nextTick();
  return event;
};

describe("focus", () => {
  it("goes to the new item's control after Add", async () => {
    form = await mountAdminForm("work", WORK);
    await form.press("Add stack item");
    expect(document.activeElement).toBe(form.control("Stack item 4"));
  });

  it("goes to the first field of a new object", async () => {
    form = await mountAdminForm("resume", JOBS);
    await form.press("Add experience item");
    expect(document.activeElement).toBe(form.control("Role", group("Experience item 3")));
  });

  it("stays with the moved item, on its handle", async () => {
    form = await mountAdminForm("work", WORK);
    await form.press("Move stack item 1 down");
    expect(stack()).toEqual(["b", "a", "c"]);
    expect(focused()).toBe("Reorder stack item 2");
  });

  it("goes to an object's own handle, not to one of a list inside it", async () => {
    form = await mountAdminForm("resume", JOBS);
    await form.press("Move experience item 2 up");
    expect(jobs()).toEqual(["Second", "First"]);
    expect(focused()).toBe("Reorder experience item 1");
  });

  it("goes to the next item after Remove, then to the one before, then to Add", async () => {
    form = await mountAdminForm("work", WORK);
    await form.press("Remove stack item 2");
    expect(focused()).toBe("Reorder stack item 2");
    await form.press("Remove stack item 2");
    expect(focused()).toBe("Reorder stack item 1");
    await form.press("Remove stack item 1");
    expect(stack()).toEqual([]);
    expect(focused()).toBe("Add stack item");
  });
});

describe("item identity", () => {
  it("moves an item's own elements along with it, so nothing typed or focused is left behind", async () => {
    form = await mountAdminForm("work", WORK);
    const input = form.control("Stack item 3");
    await form.press("Move stack item 3 up");
    expect(form.control("Stack item 2")).toBe(input);
    await form.press("Remove stack item 1");
    expect(form.control("Stack item 1")).toBe(input);
    expect(input.value).toBe("c");
  });

  it("writes no ids into the data", async () => {
    form = await mountAdminForm("resume", JOBS);
    await form.press("Move experience item 1 down");
    expect(form.last()).toStrictEqual({ ...JOBS, experience: [JOBS.experience[1], JOBS.experience[0]] });
  });

  it("follows a list that changes from outside", async () => {
    form = await mountAdminForm("work", WORK);
    await form.wrapper.setProps({ modelValue: { ...WORK, stack: ["x"] } });
    expect(form.control("Stack item 1").value).toBe("x");
    expect(() => form.control("Stack item 2")).toThrow();
    await form.wrapper.setProps({ modelValue: { ...WORK, stack: ["x", "y", "z", "w"] } });
    expect(form.control("Stack item 4").value).toBe("w");
    expect(form.updates).not.toHaveBeenCalled();
  });
});

describe("the handle", () => {
  it("moves the item with the arrow keys, and stops at the ends", async () => {
    form = await mountAdminForm("work", WORK);
    const handle = form.button("Reorder stack item 1");
    expect(handle.getAttribute("tabindex")).toBe("0");
    const down = await key(handle, "ArrowDown");
    expect(down.defaultPrevented).toBe(true);
    await key(document.activeElement!, "ArrowDown");
    expect(stack()).toEqual(["b", "c", "a"]);
    form.updates.mockClear();
    await key(document.activeElement!, "ArrowDown");
    expect(form.updates).not.toHaveBeenCalled();
    await key(document.activeElement!, "ArrowUp");
    expect(stack()).toEqual(["b", "a", "c"]);
    expect(focused()).toBe("Reorder stack item 2");
  });

  it("says how to use it", async () => {
    form = await mountAdminForm("work", WORK);
    expect(form.errorsOf(form.button("Reorder stack item 1"))).toBe("Drag, or press the up and down arrow keys.");
  });
});

describe("announcements", () => {
  it("says where an item went and what was removed", async () => {
    form = await mountAdminForm("work", WORK);
    expect(status()).toEqual([]);
    await form.press("Move stack item 3 up");
    expect(status()).toEqual(["Stack item moved to position 2 of 3"]);
    await form.press("Remove stack item 1");
    expect(status()).toEqual(["Stack item 1 removed, 2 left"]);
  });
});

describe("drag and drop", () => {
  it("only the handle can be dragged", async () => {
    form = await mountAdminForm("work", WORK);
    const draggable = [...form.wrapper.element.querySelectorAll("[draggable=true]")];
    expect(draggable.map((d) => d.getAttribute("aria-label"))).toEqual([
      "Reorder stack item 1",
      "Reorder stack item 2",
      "Reorder stack item 3",
    ]);
  });

  it("puts the item where it is dropped", async () => {
    form = await mountAdminForm("work", WORK);
    await drag(form.button("Reorder stack item 1"), "dragstart");
    const target = form.control("Stack item 3");
    expect((await drag(target, "dragover")).defaultPrevented).toBe(true);
    expect((await drag(target, "drop")).defaultPrevented).toBe(true);
    expect(stack()).toEqual(["b", "c", "a"]);
    expect(focused()).toBe("Reorder stack item 3");
  });

  it("marks the dragged item and the side it will land on, until the drop", async () => {
    form = await mountAdminForm("work", WORK);
    const marks = () => form.wrapper.findAll(".admin-list__item").map((i) => [i.attributes("data-dragged"), i.attributes("data-drop")]);
    await drag(form.button("Reorder stack item 2"), "dragstart");
    await drag(form.control("Stack item 1"), "dragover");
    expect(marks()).toEqual([[undefined, "before"], ["true", undefined], [undefined, undefined]]);
    await drag(form.control("Stack item 3"), "dragover");
    expect(marks()).toEqual([[undefined, undefined], ["true", undefined], [undefined, "after"]]);
    await drag(form.control("Stack item 3"), "drop");
    expect(marks().flat().filter(Boolean)).toEqual([]);
    form.updates.mockClear();
    await drag(form.control("Stack item 1"), "drop");
    expect(form.updates).not.toHaveBeenCalled();
  });

  it("changes nothing when dropped on itself, or cancelled", async () => {
    form = await mountAdminForm("work", WORK);
    await drag(form.button("Reorder stack item 1"), "dragstart");
    await drag(form.control("Stack item 1"), "drop");
    await drag(form.button("Reorder stack item 1"), "dragstart");
    await drag(form.button("Reorder stack item 1"), "dragend");
    await drag(form.control("Stack item 3"), "drop");
    expect(form.updates).not.toHaveBeenCalled();
  });

  it("takes no item from another list, nor anything else that is dragged", async () => {
    form = await mountAdminForm("resume", JOBS);
    const second = group("Experience item 2");
    expect((await drag(form.control("Bullet 1", second), "dragover")).defaultPrevented).toBe(false);
    await drag(form.button("Reorder bullet 1", group("Experience item 1")), "dragstart");
    expect((await drag(form.control("Bullet 2", second), "dragover")).defaultPrevented).toBe(false);
    await drag(form.control("Bullet 2", second), "drop");
    expect(form.updates).not.toHaveBeenCalled();
  });

  it("drops an object on another one, also over a list inside it", async () => {
    form = await mountAdminForm("resume", JOBS);
    await drag(form.button("Reorder experience item 1"), "dragstart");
    await drag(form.control("Bullet 1", group("Experience item 2")), "drop");
    expect(jobs()).toEqual(["Second", "First"]);
  });
});

describe("object lists", () => {
  it("edits one field of one item", async () => {
    form = await mountAdminForm("resume", JOBS);
    const second = group("Experience item 2");
    const bullet = form.control("Bullet 2", second);
    expect(bullet.tagName).toBe("TEXTAREA");
    await form.type(bullet, "new");
    expect(form.last()).toEqual({
      ...JOBS,
      experience: [JOBS.experience[0], { ...JOBS.experience[1], bullets: ["2a", "new"] }],
    });
  });

  it("starts a new item from its empty fields", async () => {
    form = await mountAdminForm("resume", RESUME);
    await form.press("Add education item");
    expect((form.last()?.education as Data[])[1]).toStrictEqual({ school: "", location: "", degree: "" });
    expect(form.valid).toHaveBeenLastCalledWith(false);
  });
});

describe("issues in lists", () => {
  it("shows each at its own item, by index", async () => {
    const experience = [JOBS.experience[0], { ...JOBS.experience[1], bullets: ["2a", 5] }];
    form = await mountAdminForm("resume", { ...JOBS, experience });
    const bullet = form.control("Bullet 2", group("Experience item 2"));
    expect(bullet.getAttribute("aria-invalid")).toBe("true");
    expect(form.errorsOf(bullet)).toContain("expected string");
    expect(form.wrapper.findAll("[aria-invalid]")).toHaveLength(1);
  });

  it("shows an issue about a list, or an item of it, at that place", async () => {
    form = await mountAdminForm("resume", JOBS, [
      { path: ["experience"], message: "too many jobs" },
      { path: ["experience", 1], message: "job is a duplicate" },
      { path: ["experience", 0, "bullets"], message: "too few bullets" },
    ]);
    const lists = form.wrapper.findAll("fieldset");
    const errorsOfList = (title: string) =>
      lists.filter((l) => l.find("legend").text() === title).map((l) => form.errorsOf(l.element));
    expect(errorsOfList("Experience")).toEqual(["too many jobs"]);
    expect(errorsOfList("Bullets")).toEqual(["too few bullets", null]);
    expect(form.errorsOf(group("Experience item 2"))).toBe("job is a duplicate");
    expect(form.wrapper.find("[role=alert]").exists()).toBe(false);
  });

  it("does not follow the index to another item after a move", async () => {
    form = await mountAdminForm("work", WORK, [{ path: ["stack", 0], message: "a is banned" }]);
    expect(form.errorsOf(form.control("Stack item 1"))).toBe("a is banned");
    await form.press("Move stack item 1 down");
    expect(form.errorsOf(form.control("Stack item 1"))).toBeNull();
  });
});
