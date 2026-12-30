// @vitest-environment nuxt
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { defineComponent, h, ref } from "vue";
import { mount } from "@vue/test-utils";
import { parse } from "yaml";
import type { z } from "zod";
import { resumeSchema, workSchema } from "#shared/schemas";
import { THEME_IDS, THEME_LABELS } from "#shared/themeIds";
import type { ContentType } from "#shared/types/content";
import AdminForm from "~/components/admin/AdminForm.vue";
import { mountAdminForm, type Data } from "./mountAdminForm";

const WORK = { title: "Alpha", year: 2024, role: "Engineer", stack: ["Vue"], featured: true, summary: "s" };
const POST = { title: "Hello", date: "2026-12-01", tags: ["a"], excerpt: "e" };
const ABOUT = { title: "About", summary: "s" };
const SITE = { theme: "default", board: { name: "n", title: "t", status: "s" } };
const RESUME: Data = parse(readFileSync("tests/fixtures/content/resume.yml", "utf8"));

let form: Awaited<ReturnType<typeof mountAdminForm>>;
afterEach(() => form?.wrapper.unmount());

const freeze = <T extends object>(value: T): T => {
  Object.values(value).forEach((v) => typeof v === "object" && v !== null && freeze(v));
  return Object.freeze(value);
};

describe("fields", () => {
  it("gives every control of the resume a visible label of its own", async () => {
    form = await mountAdminForm("resume", RESUME);
    const controls = [...form.wrapper.element.querySelectorAll("input, textarea, select")];
    expect(controls.length).toBeGreaterThan(20);
    const ids = controls.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    const unlabelled = ids.filter((id) => !form.wrapper.find(`label[for="${id}"]`).text());
    expect(unlabelled).toEqual([]);
  });

  it("names the group of an object field", async () => {
    form = await mountAdminForm("site", SITE);
    const group = form.wrapper.findAll("fieldset").at(-1)!;
    expect(group.find("legend").text()).toBe("Departures board");
    expect(form.control("Status", group.element).value).toBe("s");
  });

  it("does not trim typed text", async () => {
    form = await mountAdminForm("work", WORK);
    await form.type(form.control("Title"), "  spaced  ");
    expect(form.last()).toEqual({ ...WORK, title: "  spaced  " });
  });

  it("emits a new object and never writes to the prop", async () => {
    const board = freeze(structuredClone(SITE));
    form = await mountAdminForm("site", board);
    await form.type(form.control("Status"), "Boarding");
    expect(form.last()).toEqual({ ...SITE, board: { ...SITE.board, status: "Boarding" } });
    expect(board).toEqual(SITE);
  });

  it("shows a summary as a multi-line control and a date as a date control", async () => {
    form = await mountAdminForm("writing", POST);
    expect(form.control("Excerpt").tagName).toBe("TEXTAREA");
    expect(form.control("Date").type).toBe("date");
    await form.type(form.control("Date"), "2026-12-24");
    expect(form.last()).toEqual({ ...POST, date: "2026-12-24" });
  });

  it("offers the themes and emits the chosen one", async () => {
    form = await mountAdminForm("site", SITE);
    const select = form.wrapper.find("select");
    expect(select.findAll("option").map((o) => o.text())).toEqual(Object.values(THEME_LABELS));
    await select.setValue("living-type");
    expect(form.last()).toEqual({ ...SITE, theme: "living-type" });
  });

  it("ticks every theme until the site has a list, and emits the list in order", async () => {
    form = await mountAdminForm("site", SITE);
    const boxes = () => form.wrapper.findAll<HTMLInputElement>(".admin-choices input");
    expect(boxes().map((b) => b.element.checked)).toEqual(THEME_IDS.map(() => true));
    await boxes()[1]!.setValue(false);
    expect(form.last()).toEqual({ ...SITE, themes: THEME_IDS.filter((id) => id !== "living-type") });
    await boxes()[0]!.setValue(false);
    await boxes()[1]!.setValue(true);
    expect(form.last()).toEqual({ ...SITE, themes: THEME_IDS.slice(1) });
    expect(form.valid).toHaveBeenLastCalledWith(true);
    // All again is no list, so that a new theme counts too.
    await boxes()[0]!.setValue(true);
    expect(form.last()).toEqual(SITE);
  });

  it("shows a theme that no longer exists as a problem of the list, until a box is used", async () => {
    form = await mountAdminForm("site", { ...SITE, themes: ["neon", "query"] });
    const group = form.wrapper.findAll("fieldset")[0]!;
    expect(group.text()).toContain("Must be one of the themes in the list");
    expect(form.wrapper.find("[role=alert]").exists()).toBe(false);
    await group.findAll("input")[0]!.setValue(true);
    expect(form.last()).toEqual({ ...SITE, themes: ["default", "query"] });
  });

  it("shows that nothing is chosen when the stored choice is not on offer", async () => {
    form = await mountAdminForm("site", { ...SITE, theme: "neon" });
    const select = form.wrapper.find("select");
    expect(select.element.selectedOptions[0]?.text).toBe("Choose one");
    expect(form.errorsOf(select.element)).toBe("Must be one of the themes in the list");
  });

  it("emits a checkbox as a boolean, off as well as on", async () => {
    form = await mountAdminForm("work", WORK);
    const box = form.control("Featured");
    expect(box.checked).toBe(true);
    box.click();
    await form.wrapper.vm.$nextTick();
    expect(form.last()).toEqual({ ...WORK, featured: false });
  });
});

describe("lists", () => {
  it("adds, moves and removes a stack item without mutating the prop", async () => {
    const data = freeze({ ...WORK, stack: ["a", "b"] });
    form = await mountAdminForm("work", data);
    await form.press("Add stack item");
    expect(form.last()).toEqual({ ...WORK, stack: ["a", "b", ""] });
    await form.type(form.control("Stack item 3"), "c");
    await form.press("Move stack item 3 up");
    expect(form.last()).toEqual({ ...WORK, stack: ["a", "c", "b"] });
    await form.press("Remove stack item 1");
    expect(form.last()).toEqual({ ...WORK, stack: ["c", "b"] });
    expect(data.stack).toEqual(["a", "b"]);
  });

  it("move up is disabled on the first item", async () => {
    form = await mountAdminForm("work", { ...WORK, stack: ["a", "b", "c"] });
    const disabled = (name: string) => form.button(name).disabled;
    expect([1, 2, 3].map((n) => disabled(`Move stack item ${n} up`))).toEqual([true, false, false]);
    expect([1, 2, 3].map((n) => disabled(`Move stack item ${n} down`))).toEqual([false, false, true]);
  });
});

describe("numbers", () => {
  it("emits a number, and nothing at all when emptied", async () => {
    form = await mountAdminForm("work", WORK);
    const year = form.control("Year");
    expect(year.value).toBe("2024");
    await form.type(year, "2025");
    expect(form.last()).toEqual({ ...WORK, year: 2025 });
    await form.type(year, "");
    expect(form.last()).not.toHaveProperty("year");
    expect(year.value).toBe("");
    expect(form.errorsOf(year)).toBe("Must be a number");
  });

  it("keeps a text that is not a number in view, with the schema's error", async () => {
    form = await mountAdminForm("work", WORK);
    const year = form.control("Year");
    await form.type(year, "20x4");
    expect(year.value).toBe("20x4");
    expect(year.getAttribute("aria-invalid")).toBe("true");
    expect(form.errorsOf(year)).toBe("Must be a number");
  });

  it("keeps the text as typed while it reads as the same number", async () => {
    form = await mountAdminForm("work", WORK);
    const year = form.control("Year");
    await form.type(year, "02024");
    expect(form.last()).toEqual(WORK);
    expect(year.value).toBe("02024");
    await form.wrapper.setProps({ modelValue: { ...WORK, year: 1999 } });
    expect(year.value).toBe("1999");
  });
});

describe("optional fields", () => {
  it("leaves out an emptied cover", async () => {
    form = await mountAdminForm("work", { ...WORK, cover: "/media/a.png" });
    await form.type(form.control("Cover image path (optional)"), "");
    expect(form.last()).toStrictEqual(WORK);
    expect(form.valid).toHaveBeenLastCalledWith(true);
  });

  it("says what to type for a cover that is not on this site", async () => {
    form = await mountAdminForm("work", WORK);
    const cover = form.control("Cover image path (optional)");
    await form.type(cover, "https://example.com/a.png");
    expect(form.last()).toEqual({ ...WORK, cover: "https://example.com/a.png" });
    expect(form.errorsOf(cover)).toBe("Must be a path on this site that starts with one /, such as /media/name.png");
    expect(form.valid).toHaveBeenLastCalledWith(false);
    await form.type(cover, "/media/a.png");
    expect(form.valid).toHaveBeenLastCalledWith(true);
  });

  it("starts the portrait with its first field and leaves it out once both are empty", async () => {
    form = await mountAdminForm("about", ABOUT);
    expect(form.wrapper.find("legend").text()).toBe("Portrait (optional)");
    expect(form.valid).toHaveBeenLastCalledWith(true);

    await form.type(form.control("Image path"), "/media/me.jpg");
    expect(form.last()).toStrictEqual({ ...ABOUT, portrait: { src: "/media/me.jpg", alt: "" } });
    expect(form.control("Image description").getAttribute("aria-invalid")).toBe("true");
    expect(form.valid).toHaveBeenLastCalledWith(false);

    await form.type(form.control("Image path"), "");
    expect(form.last()).toStrictEqual(ABOUT);
    expect(form.valid).toHaveBeenLastCalledWith(true);
  });

  it("keeps an emptied required text", async () => {
    form = await mountAdminForm("work", WORK);
    await form.type(form.control("Title"), "");
    expect(form.last()).toStrictEqual({ ...WORK, title: "" });
  });
});

describe("validation", () => {
  it("shows the date error under the date field", async () => {
    form = await mountAdminForm("writing", { ...POST, date: "2026-1-2" });
    const date = form.control("Date");
    expect(date.getAttribute("aria-invalid")).toBe("true");
    expect(form.errorsOf(date)).toBe("date must be YYYY-MM-DD");
  });

  it("clears a resume's missing groups and lists one by one as they are filled in", async () => {
    form = await mountAdminForm("resume", {});
    const groups = () => form.wrapper.findAll("fieldset").map((g) => [g.find("legend").text(), form.errorsOf(g.element)]);
    expect(groups()).toContainEqual(["Header", "Must be filled in"]);
    expect(groups()).toContainEqual(["Skills", "Must be a list, so add an item"]);
    await form.type(form.control("Name"), "N");
    await form.press("Add skill");
    await form.press("Remove skill 1");
    expect(groups()).toContainEqual(["Header", null]);
    expect(groups()).toContainEqual(["Skills", null]);
    expect(form.errorsOf(form.control("GitHub username"))).toBe("Must not be empty");
  });

  it("marks nothing on a valid field", async () => {
    form = await mountAdminForm("writing", POST);
    const date = form.control("Date");
    expect(date.hasAttribute("aria-invalid")).toBe(false);
    expect(date.hasAttribute("aria-describedby")).toBe(false);
  });

  it("emits valid false while a required field is empty", async () => {
    form = await mountAdminForm("work", WORK);
    await form.type(form.control("Title"), " ");
    expect(form.last()).toEqual({ ...WORK, title: " " });
    expect(form.errorsOf(form.control("Title"))).toBe("Must not be empty");
    expect(form.valid).toHaveBeenLastCalledWith(false);
    await form.type(form.control("Title"), "Alpha");
    expect(form.valid).toHaveBeenLastCalledWith(true);
    await form.type(form.control("Year"), "");
    expect(form.valid).toHaveBeenLastCalledWith(false);
    await form.type(form.control("Year"), "2024");
    expect(form.valid).toHaveBeenLastCalledWith(true);
  });

  it.each([
    [true, POST],
    [false, { ...POST, date: "" }],
  ])("emits valid %s for the value it starts with", async (expected, data) => {
    form = await mountAdminForm("writing", data);
    expect(form.valid.mock.calls).toEqual([[expected]]);
  });
});

describe("a value from outside", () => {
  it("replaces what the fields show, without an emit", async () => {
    form = await mountAdminForm("work", WORK);
    await form.type(form.control("Title"), "Mine");
    form.updates.mockClear();
    await form.wrapper.setProps({ modelValue: { ...WORK, title: "Theirs", year: 1999, stack: ["a", "b"] } });
    expect(form.control("Title").value).toBe("Theirs");
    expect(form.control("Year").value).toBe("1999");
    expect(form.control("Stack item 2").value).toBe("b");
    expect(form.updates).not.toHaveBeenCalled();
  });

  /** A parent that keeps the value in a ref, so the form is handed reactive proxies. */
  const mountInHost = (type: ContentType, schema: z.ZodObject, data: Data) => {
    const state = ref<Data>(structuredClone(data));
    const emitted: Data[] = [];
    const Host = defineComponent(() => () =>
      h(AdminForm, {
        schema,
        type,
        modelValue: state.value,
        issues: [],
        "onUpdate:modelValue": (value: Data) => {
          emitted.push(value);
          state.value = value;
        },
      }),
    );
    return { host: mount(Host, { attachTo: document.body }), state, emitted };
  };

  it("works on a reactive value and emits plain data", async () => {
    const [job] = RESUME.experience as Data[];
    const data = { ...RESUME, experience: [job, { ...job, role: "Second" }] };
    const { host, emitted } = mountInHost("resume", resumeSchema, data);
    const role = host.findAll("label").filter((l) => l.text() === "Role")[1]!.attributes("for");
    await host.find(`[id="${role}"]`).setValue("One");
    await host.find(`[id="${role}"]`).setValue("Two");
    expect(structuredClone(emitted.at(-1))).toEqual({ ...data, experience: [job, { ...job, role: "Two" }] });
    await host.find('[aria-label="Move experience item 1 down"]').trigger("click");
    expect(structuredClone(emitted.at(-1))?.experience).toEqual([{ ...job, role: "Two" }, job]);
    host.unmount();
  });

  it("follows a parent that changes its own data in place", async () => {
    const { host, state } = mountInHost("work", workSchema, WORK);
    (state.value.stack as string[]).push("Nuxt");
    await host.vm.$nextTick();
    expect(host.findAll(".admin-list input").map((i) => (i.element as HTMLInputElement).value)).toEqual(["Vue", "Nuxt"]);
    host.unmount();
  });
});

describe("issues from the server", () => {
  const issue = { path: ["title"], message: "title is taken" };

  it("shows them at their fields, beside the schema's own", async () => {
    form = await mountAdminForm("writing", { ...POST, date: "" }, [
      { path: ["date"], message: "date must be YYYY-MM-DD" },
      issue,
    ]);
    expect(form.errorsOf(form.control("Title"))).toBe("title is taken");
    expect(form.errorsOf(form.control("Date"))).toBe("date must be YYYY-MM-DD");
  });

  it("drops one when its field changes, and keeps the others", async () => {
    form = await mountAdminForm("writing", POST, [issue, { path: ["excerpt"], message: "too dull" }]);
    await form.type(form.control("Title"), "Other");
    expect(form.errorsOf(form.control("Title"))).toBeNull();
    expect(form.errorsOf(form.control("Excerpt"))).toBe("too dull");
  });

  it("shows the same issue again when the server repeats it for the new value", async () => {
    form = await mountAdminForm("writing", POST, [issue]);
    await form.type(form.control("Title"), "Other");
    await form.wrapper.setProps({ issues: [{ ...issue }] });
    expect(form.errorsOf(form.control("Title"))).toBe("title is taken");
  });

  it("shows an issue about a group at the group", async () => {
    form = await mountAdminForm("site", SITE, [{ path: ["board"], message: "board is closed" }]);
    expect(form.errorsOf(form.wrapper.findAll("fieldset").at(-1)!.element)).toBe("board is closed");
  });

  it("shows an issue with no field at the top, with its path", async () => {
    form = await mountAdminForm("writing", POST, [
      { path: ["bodyMd"], message: "body is too long" },
      { path: [], message: "not today" },
    ]);
    const top = form.wrapper.find("[role=alert]");
    expect(top.findAll("li").map((li) => li.text())).toEqual(["bodyMd: body is too long", "not today"]);
    expect(form.wrapper.element.firstElementChild).toBe(top.element);
  });

  it("does not let them change valid, which is the schema's answer", async () => {
    form = await mountAdminForm("writing", POST, [issue]);
    expect(form.valid.mock.calls).toEqual([[true]]);
  });
});
