// @vitest-environment nuxt
import { describe, it, expect } from "vitest";
import type { App } from "vue";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import ContentBody from "~/components/ContentBody.vue";
import type { MinimarkBody } from "#shared/types/content";

const body: MinimarkBody = {
  type: "minimark",
  value: [
    ["h2", { id: "intro" }, "Intro"],
    ["p", {}, "Read ", ["a", { href: "/work/01-jump" }, "Jump"], " and ", ["code", {}, "x"], "."],
    ["ul", {}, ["li", {}, "one"]],
  ],
};

// The markup the file-based site's <ContentRenderer :value> produced for the same body, prose components
// included, less the empty class="" it put on the root.
const CONTENT_RENDERER_HTML = `<div>
  <h2 id="intro"><a href="#intro">Intro</a></h2>
  <p>Read <a href="/work/01-jump">Jump</a> and <code>x</code>.</p>
  <ul>
    <li>one</li>
  </ul>
</div>`;

describe("ContentBody", () => {
  it("renders a minimark body as ContentRenderer did", async () => {
    // MDCRenderer reads the mdc config (prose on) from `app.$nuxt`, which Nuxt sets on its own app
    // but mountSuspended's test app lacks.
    const nuxtApp = useNuxtApp();
    const linkNuxt = { install: (app: App) => Object.assign(app, { $nuxt: nuxtApp }) };
    const wrapper = await mountSuspended(ContentBody, { props: { value: { body } }, global: { plugins: [linkNuxt] } });
    expect(wrapper.html()).toBe(CONTENT_RENDERER_HTML);
  });
});
