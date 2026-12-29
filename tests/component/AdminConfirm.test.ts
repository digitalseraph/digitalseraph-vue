// @vitest-environment nuxt
import { mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AdminConfirm from "~/components/admin/AdminConfirm.vue";

let wrapper: VueWrapper;
let opener: HTMLButtonElement;
const PROPS = { title: "Discard the draft?", message: "The published version stays.", action: "Discard draft" };

function open(props: { typeToConfirm?: string } = {}) {
  opener = document.body.appendChild(document.createElement("button"));
  opener.focus();
  wrapper = mount(AdminConfirm, { attachTo: document.body, props: { ...PROPS, ...props } });
}
const dialog = () => wrapper.get("dialog").element as HTMLDialogElement;
const button = (name: string) => wrapper.findAll("button").find((b) => b.text() === name)!;
const outcomes = () => Object.keys(wrapper.emitted()).filter((name) => name === "confirm" || name === "cancel");

beforeEach(() => {
  vi.spyOn(HTMLDialogElement.prototype, "showModal");
});
afterEach(() => {
  wrapper.unmount();
  opener.remove();
  vi.restoreAllMocks();
});

describe("AdminConfirm", () => {
  it("opens as a modal, named and described, with the focus on Cancel", () => {
    open();
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalledOnce();
    const { "aria-labelledby": label, "aria-describedby": description } = wrapper.get("dialog").attributes();
    expect(document.getElementById(label!)!.textContent).toBe(PROPS.title);
    expect(document.getElementById(description!)!.textContent).toBe(PROPS.message);
    expect(document.activeElement).toBe(button("Cancel").element);
  });

  it.each([
    ["Cancel", "cancel"],
    ["Discard draft", "confirm"],
  ])("closes on %s, says %s once and gives the focus back", async (name, outcome) => {
    open();
    await button(name).trigger("click");
    // happy-dom does not submit a form by a click everywhere, so this is also covered in the browser.
    if (dialog().open) await wrapper.get("form").trigger("submit");
    expect(dialog().open).toBe(false);
    expect(outcomes()).toEqual([outcome]);
    expect(wrapper.emitted(outcome)).toHaveLength(1);
    expect(document.activeElement).toBe(opener);
  });

  it("counts as cancelled when the browser closes it, as Escape does", () => {
    open();
    dialog().close();
    expect(outcomes()).toEqual(["cancel"]);
    expect(document.activeElement).toBe(opener);
  });

  it("asks for the text to be typed first, exactly", async () => {
    open({ typeToConfirm: "a-post" });
    const field = wrapper.get("input");
    expect(wrapper.get(`label[for="${field.attributes("id")}"]`).text()).toBe("Type a-post to confirm");
    expect(document.activeElement).toBe(button("Cancel").element);
    for (const wrong of ["", "a-pos", "A-post", "a-post "]) {
      await field.setValue(wrong);
      expect(button("Discard draft").element.disabled, wrong).toBe(true);
      await wrapper.get("form").trigger("submit");
      expect(outcomes()).toEqual([]);
    }
    await field.setValue("a-post");
    expect(button("Discard draft").element.disabled).toBe(false);
    await wrapper.get("form").trigger("submit");
    expect(outcomes()).toEqual(["confirm"]);
  });

  it("has no field when nothing has to be typed", () => {
    open();
    expect(wrapper.find("input").exists()).toBe(false);
  });
});
