import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const css = readFileSync("app/themes/departures-board/tokens.css", "utf8");
const fonts = readFileSync("app/themes/departures-board/fonts.css", "utf8");
const board = readFileSync("app/themes/departures-board/components/DbBoard.vue", "utf8");

const DARK = ':root[data-theme-name="departures-board"]:not([data-theme="light"])';
const LIGHT = ':root[data-theme-name="departures-board"][data-theme="light"]';

/** Declaration block of the rule whose selector is exactly `selector`. */
function block(selector: string, from = 0): string {
  const start = css.indexOf(`${selector} {`, from);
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
  ["ink", "tile"],
  ["muted", "ground"],
  ["muted", "tile"],
  ["accent", "ground"],
  ["accent", "tile"],
  ["on-accent", "accent"],
];

describe("departures board tokens", () => {
  for (const [mode, selector] of [["dark", DARK], ["light", LIGHT]] as const) {
    describe(mode, () => {
      const body = block(selector);
      for (const [fg, bg] of PAIRS) {
        it(`${fg} on ${bg} is at least 4.5:1`, () => {
          expect(contrast(hex(body, `--db-${fg}`), hex(body, `--db-${bg}`))).toBeGreaterThanOrEqual(4.5);
        });
      }
      it("maps the shared tokens", () => {
        expect(body).toContain("--canvas: var(--db-ground)");
        expect(body).toContain("--canvas-raised: var(--db-tile)");
        expect(body).toContain("--text: var(--db-ink)");
        expect(body).toContain("--accent: var(--db-accent)");
        expect(body).toContain("--db-seam:");
        expect(body).toContain(`color-scheme: ${mode}`);
      });
    });
  }

  it("scopes every selector to the departures-board theme", () => {
    const selectors = css
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace("@media print {", "")
      .split("}")
      .map((r) => r.split("{")[0]!.trim())
      .filter(Boolean);
    expect(selectors.length).toBeGreaterThan(0);
    for (const s of selectors) expect(s.startsWith(':root[data-theme-name="departures-board"]')).toBe(true);
  });

  it("prints with the light ink in either mode, as the last block", () => {
    const at = css.indexOf("@media print");
    expect(at).toBeGreaterThan(css.lastIndexOf(LIGHT + " {"));
    const body = block(DARK, at);
    expect(hex(body, "--db-ink")).toBe(hex(block(LIGHT), "--db-ink"));
    expect(hex(body, "--db-ground")).toBe(hex(block(LIGHT), "--db-ground"));
    expect(body).toContain("color-scheme: light");
  });

  it("sets the type families", () => {
    expect(css).toMatch(/--font-display:\s*"Geist", system-ui, sans-serif/);
    expect(css).toMatch(/--font-mono:\s*"Martian Mono", ui-monospace, SFMono-Regular, Menlo, monospace/);
  });
});

describe("departures board fonts", () => {
  it("declares both families as woff2 with swap", () => {
    for (const f of ["Martian Mono", "Geist"]) expect(fonts).toContain(`font-family: "${f}"`);
    expect(fonts.match(/format\("woff2"\)/g)).toHaveLength(2);
    expect(fonts.match(/font-display: swap/g)).toHaveLength(2);
    expect(fonts).toContain("/fonts/MartianMono-latin-wght.woff2");
    expect(fonts).toContain("/fonts/Geist-latin-wght.woff2");
  });
});

describe("board styles", () => {
  it("gates the flip on [data-enter] with fill-mode backwards and honours reduced motion", () => {
    expect(board).toMatch(/\[data-enter\][^{]*\.db-board__glyph/);
    expect(board).toContain("db-flip");
    expect(board).toContain("backwards");
    expect(board).toContain("prefers-reduced-motion: reduce");
    expect(board).toContain("white-space: nowrap");
  });
});
