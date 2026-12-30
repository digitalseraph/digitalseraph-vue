// @vitest-environment nuxt
import { mountSuspended, registerEndpoint } from "@nuxt/test-utils/runtime";
import { flushPromises } from "@vue/test-utils";
import { expect, it } from "vitest";
import TheCommandPalette from "~/components/layout/TheCommandPalette.vue";
import { useThemeStore } from "~/stores/theme";

registerEndpoint("/api/content/refs", () => ({ projects: [], posts: [] }));

it.each([
  [["default", "reading"], ["theme: default", "theme: reading", "theme: use site default"]],
  [["default"], []],
] as const)("with %j on offer it lists %j", async (offered, expected) => {
  useThemeStore().initName("default", offered);
  const wrapper = await mountSuspended(TheCommandPalette, { props: { open: true }, attachTo: document.body });
  await flushPromises();
  const entries = [...document.body.querySelectorAll("[role=option]")].map((e) => e.textContent!);
  expect(entries.length).toBeGreaterThan(3);
  const found = entries.flatMap((text) => /theme: .+?(?=action|$)/.exec(text) ?? []);
  expect(found).toEqual(expected);
  wrapper.unmount();
});
