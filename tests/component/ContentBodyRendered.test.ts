// @vitest-environment nuxt
import { describe, it, expect, vi } from "vitest";
import type { App } from "vue";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import ContentBody from "~/components/ContentBody.vue";
import { renderMarkdown } from "../../server/utils/markdown";

// The markup a visitor's browser gets: the stored body goes through ContentBody and MDCRenderer, which is
// where a tag such as `i_frame` used to turn into a real iframe.
async function renderedHtml(markdown: string): Promise<string> {
  const body = await renderMarkdown(markdown);
  const nuxtApp = useNuxtApp();
  const linkNuxt = { install: (app: App) => Object.assign(app, { $nuxt: nuxtApp }) };
  const wrapper = await mountSuspended(ContentBody, { props: { value: { body } }, global: { plugins: [linkNuxt] } });
  return wrapper.html();
}

describe("the HTML a rendered Markdown body becomes", () => {
  it.each(["i_frame", "IFrame", "iframe", "fr_ame", "frame_set", "ob_ject", "em_bed", "fo_rm", "me_ta", "li_nk", "sty_le"])(
    "has no frame, embed, form, meta, link or style element for <%s>",
    async (tag) => {
      const html = await renderedHtml(`<div><${tag} src="/x" action="https://evil.example">inner</${tag}></div>`);
      expect(html).not.toMatch(/<(i-?frame|frame|frameset|object|embed|form|meta|link|style)\b/i);
    },
  );

  it.each([
    ["a style attribute", '<div style="position:fixed;inset:0">x</div>'],
    ["a class", '<div class="fixed inset-0">x</div>'],
    ["v-bind", `<div v-bind='{"style":"position:fixed;inset:0"}'>x</div>`],
    ["v-model:style", '<div v-model:style="position:fixed;inset:0">x</div>'],
    ["the component renderer as a block", `::m-d-c-renderer{:body='{"type":"root","children":[{"type":"element","tag":"iframe","props":{"src":"https://evil.example","style":"position:fixed"},"children":[]}]}'}`],
    ["the component renderer with a tag", `::m-d-c-renderer{tag="iframe" src="https://evil.example" :body='{"type":"root","children":[]}'}`],
  ])("has no overlay or frame from %s", async (_name, markdown) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const html = await renderedHtml(markdown);
    // Typed text may mention these words; no tag may carry them.
    expect(html).not.toMatch(/<iframe|<[a-z][^>]*\b(style|class|v-bind)=/i);
  });

  it("shows MDC-looking text as typed and evaluates nothing", async () => {
    const html = await renderedHtml("at 10:30, :word, {curly} and {{ 1 + 1 }}");
    expect(html).toContain("at 10:30, :word, {curly} and {{ 1 + 1 }}");
  });
});
