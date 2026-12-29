import { mountSuspended } from "@nuxt/test-utils/runtime";
import type { VueWrapper } from "@vue/test-utils";
import { vi } from "vitest";
import type { z } from "zod";
import { aboutSchema, resumeSchema, siteSchema, workSchema, writingSchema } from "#shared/schemas";
import type { Issue } from "#shared/types/admin";
import type { ContentType } from "#shared/types/content";
import AdminForm from "~/components/admin/AdminForm.vue";

const SCHEMAS: Record<ContentType, z.ZodObject> = {
  about: aboutSchema,
  work: workSchema,
  writing: writingSchema,
  site: siteSchema,
  resume: resumeSchema,
};

export type Data = Record<string, unknown>;

/** Mounts the form in the page with a parent that keeps what the form emits, as the editor pages will. */
export async function mountAdminForm(type: ContentType, modelValue: Data, issues: Issue[] = []) {
  const updates = vi.fn<(value: Data) => void>();
  const valid = vi.fn<(value: boolean) => void>();
  const wrapper: VueWrapper = await mountSuspended(AdminForm, {
    attachTo: document.body,
    props: {
      schema: SCHEMAS[type],
      type,
      modelValue,
      issues,
      "onUpdate:modelValue": (value: Data) => {
        updates(value);
        void wrapper.setProps({ modelValue: value });
      },
      onValid: valid,
    },
  });

  /** The control a visible label names. `within` narrows it to one group. */
  const control = (label: string, within: Element = wrapper.element) => {
    const found = [...within.querySelectorAll("label")].find((l) => l.textContent?.trim() === label);
    const element = found && document.getElementById(found.htmlFor);
    if (!element) throw new Error(`no control labelled ${label}`);
    return element as HTMLInputElement;
  };
  const errorsOf = (element: Element) => {
    const id = element.getAttribute("aria-describedby");
    return id ? (document.getElementById(id)?.textContent?.trim() ?? null) : null;
  };
  /** Types into a control the way a browser reports it. */
  const type_ = async (element: HTMLInputElement, text: string) => {
    element.value = text;
    element.dispatchEvent(new Event("input", { bubbles: true }));
    await wrapper.vm.$nextTick();
  };
  const button = (name: string, within: Element = wrapper.element) => {
    const found = [...within.querySelectorAll<HTMLElement>("button, [role=button]")].find(
      (b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === name,
    );
    if (!found) throw new Error(`no button ${name}`);
    return found as HTMLButtonElement;
  };
  /** Clicks, then waits for the update and for the focus that follows it. */
  const press = async (name: string, within?: Element) => {
    button(name, within).click();
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();
  };
  const last = () => updates.mock.lastCall?.[0];

  return { wrapper, updates, valid, last, control, errorsOf, type: type_, button, press };
}
