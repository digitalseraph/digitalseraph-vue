// Draws each public/og/*.svg as a PNG beside it: link previews show no SVG. Run it after changing a drawing.
import { readFile, readdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const FONTS = [
  ["JetBrains Mono", 400, "JetBrainsMono-Regular"],
  ["Space Grotesk", 600, "SpaceGrotesk-SemiBold"],
];
const faces = await Promise.all(FONTS.map(async ([family, weight, file]) => {
  const data = (await readFile(`public/fonts/${file}.woff2`)).toString("base64");
  return `@font-face { font-family: "${family}"; font-weight: ${weight}; src: url(data:font/woff2;base64,${data}); }`;
}));

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const file of (await readdir("public/og")).filter((name) => name.endsWith(".svg"))) {
    const svg = await readFile(`public/og/${file}`, "utf8");
    await page.setContent(`<style>${faces.join("")} body { margin: 0 } svg { display: block }</style>${svg}`);
    // Asked for by name: `fonts.ready` alone can answer before a font has started to load.
    await page.evaluate((fonts) => Promise.all(fonts.map((font) => document.fonts.load(font))), FONTS.map(([family, weight]) => `${weight} 16px "${family}"`));
    await page.screenshot({ path: `public/og/${file.replace(".svg", ".png")}` });
    console.log(file);
  }
} finally {
  await browser.close();
}
