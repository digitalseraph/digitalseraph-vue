// @vitest-environment nuxt
import { describe, it, expect, vi } from "vitest";
import type { App } from "vue";
import { mountSuspended } from "@nuxt/test-utils/runtime";
import ContentBody from "~/components/ContentBody.vue";
import { renderMarkdown } from "../../server/utils/markdown";

// The markup a visitor's browser gets: the stored body goes through ContentBody and MDCRenderer, which is
// where a tag such as `i_frame` used to turn into a real iframe.
// Every body ends with SAFE, so a case cannot pass just because everything rendered as nothing.
const SAFE = "safe-text-after";

async function rendered(markdown: string) {
  const body = await renderMarkdown(`${markdown}\n\n${SAFE}`);
  const nuxtApp = useNuxtApp();
  const linkNuxt = { install: (app: App) => Object.assign(app, { $nuxt: nuxtApp }) };
  const wrapper = await mountSuspended(ContentBody, { props: { value: { body } }, global: { plugins: [linkNuxt] } });
  const root = wrapper.element as HTMLElement;
  expect(root.textContent).toContain(SAFE);
  return { html: wrapper.html(), text: root.textContent, tags: [...root.querySelectorAll("*")].map((el) => el.tagName.toLowerCase()) };
}

describe("the HTML a rendered Markdown body becomes", () => {
  it.each(["i_frame", "IFrame", "iframe", "fr_ame", "frame_set", "ob_ject", "em_bed", "fo_rm", "me_ta", "li_nk", "sty_le"])(
    "shows <%s> as typed and creates no element for it",
    async (tag) => {
      const typed = `<div><${tag} src="/x" action="https://evil.example">inner</${tag}></div>`;
      const { tags, text } = await rendered(typed);
      expect(tags).toEqual(["p", "p"]);
      expect(text).toContain(typed);
    },
  );

  it.each([
    ["a style attribute", '<div style="position:fixed;inset:0">x</div>'],
    ["a class", '<div class="fixed inset-0">x</div>'],
    ["v-bind", `<div v-bind='{"style":"position:fixed;inset:0"}'>x</div>`],
    ["v-model:style", '<div v-model:style="position:fixed;inset:0">x</div>'],
    ["the Nuxt payload id", '<div id="__NUXT_DATA__">junk-payload</div>'],
    ["an element named getElementById", '<img name="getElementById" src="/favicon.svg">'],
    ["an element with a teleports id", '<div id="teleports">t</div>'],
    ["an aside with inline markup", "<aside>Hello <b>big</b> world</aside>"],
    ["a figure with a caption", '<figure><img src="/a.png" alt="A"><figcaption>Caption-text</figcaption></figure>'],
    ["inline tags", "Press <kbd>K</kbd> <!-- note --> to open"],
  ])("shows %s as typed", async (_name, typed) => {
    const { tags, text } = await rendered(typed);
    expect(tags).toEqual(["p", "p"]);
    expect(text).toContain(typed);
  });

  it.each([
    ["the component renderer as a block", `::m-d-c-renderer{:body='{"type":"root","children":[{"type":"element","tag":"iframe","props":{"src":"https://evil.example","style":"position:fixed"},"children":[]}]}'}`],
    ["the component renderer with a tag", `::m-d-c-renderer{tag="iframe" src="https://evil.example" :body='{"type":"root","children":[]}'}`],
  ])("has no overlay or frame from %s", async (_name, markdown) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { html } = await rendered(markdown);
    // Typed text may mention these words; no tag may carry them.
    expect(html).not.toMatch(/<iframe|<[a-z][^>]*\b(style|class|v-bind)=/i);
  });

  it("puts no block element inside a paragraph for tags around blocks", async () => {
    const { tags, text } = await rendered("<del>\n\nPara\n\n- item\n\n</del>\n\n<span>\n<div>d</div>\n</span>");
    expect(tags).toEqual(["p", "p", "ul", "li", "p", "p", "p"]);
    for (const typed of ["<del>", "Para", "item", "</del>", "<span>", "<div>d</div>", "</span>"]) expect(text).toContain(typed);
  });

  it.each(["teleports", "__nuxt", "main"])("gives a heading %s an id the page does not use", async (text) => {
    const { html } = await rendered(`## ${text}`);
    expect(html).not.toContain(`id="${text}"`);
    expect(html).toContain(`id="${text}-section"`);
  });

  it("shows MDC-looking text as typed and evaluates nothing", async () => {
    const { text } = await rendered("at 10:30, :word, {curly} and {{ 1 + 1 }}");
    expect(text).toContain("at 10:30, :word, {curly} and {{ 1 + 1 }}");
  });
});
