import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const css = readFileSync("app/themes/living-type/tokens.css", "utf8");

const DARK = ':root[data-theme-name="living-type"]:not([data-theme="light"])';
const LIGHT = ':root[data-theme-name="living-type"][data-theme="light"]';

/** Declaration block of the rule whose selector is exactly `selector`. */
function block(selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`missing rule: ${selector}`);
  return css.slice(start, css.indexOf("}", start));
}

function hex(body: string, prop: string): string {
  const m = new RegExp(`${prop}:\\s*(#[0-9a-fA-F]{6})\\b`).exec(body);
  if (!m) throw new Error(`missing ${prop}`);
  return m[1]!;
}

// WCAG 2.x relative luminance and contrast ratio.
function luminance(h: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const PAIRS: [string, string][] = [
  ["ink", "ground"],
  ["ink", "surface"],
  ["muted", "ground"],
  ["muted", "surface"],
  ["accent", "ground"],
  ["accent", "surface"],
  ["on-accent", "accent"],
];

describe("living type tokens", () => {
  for (const [mode, selector] of [["dark", DARK], ["light", LIGHT]] as const) {
    describe(mode, () => {
      const body = block(selector);
      for (const [fg, bg] of PAIRS) {
        it(`${fg} on ${bg} is at least 4.5:1`, () => {
          expect(contrast(hex(body, `--lt-${fg}`), hex(body, `--lt-${bg}`))).toBeGreaterThanOrEqual(4.5);
        });
      }
      it("maps the shared tokens", () => {
        expect(body).toContain("--canvas: var(--lt-ground)");
        expect(body).toContain("--text: var(--lt-ink)");
        expect(body).toContain("--accent: var(--lt-accent)");
        expect(body).toContain(`color-scheme: ${mode}`);
      });
    });
  }

  it("scopes every selector to the living-type theme", () => {
    const selectors = css
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace("@media print {", "")
      .split("}")
      .map((r) => r.split("{")[0]!.trim())
      .filter(Boolean);
    expect(selectors.length).toBeGreaterThan(0);
    for (const s of selectors) expect(s.startsWith(':root[data-theme-name="living-type"]')).toBe(true);
  });

  it("prints with the light ink in either mode", () => {
    const printCss = css.slice(css.indexOf("@media print"));
    expect(printCss).toContain(DARK);
    const body = printCss.slice(printCss.indexOf(DARK), printCss.indexOf("}", printCss.indexOf(DARK)));
    expect(hex(body, "--lt-ink")).toBe(hex(block(LIGHT), "--lt-ink"));
    expect(hex(body, "--lt-ground")).toBe(hex(block(LIGHT), "--lt-ground"));
    expect(body).toContain("--text: var(--lt-ink)");
    expect(body).toContain("color-scheme: light");
  });

  it("defines the type steps and hero name size", () => {
    expect(css).toMatch(/--lt-step-0:\s*1rem/);
    for (let i = 1; i <= 5; i++) expect(css).toContain(`--lt-step-${i}:`);
    expect(css).toContain("--lt-name: clamp(3.25rem, 10.5vw, 8rem)");
  });
});

describe("living type fonts", () => {
  it("keeps code monospace while text uses Bricolage", () => {
    expect(css).toMatch(/--font-display:\s*"Bricolage Grotesque"/);
    expect(css).toMatch(/--font-mono:\s*ui-monospace, SFMono-Regular, Menlo, monospace/);
  });
});
