// Renders PWA PNG icons from the SVG mark using the preinstalled Playwright Chromium.
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

const svg = readFileSync(new URL("../public/icons/icon.svg", import.meta.url), "utf8");
const mark = `<g transform="translate(%X %Y) scale(%S)"><path d="M7 35 L19 11 L31 27 L43 11 L50 24" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M11 40 C 27 46 45 39 54 18" fill="none" stroke="#48B9FF" stroke-width="3.6" stroke-linecap="round"/><path d="M59 9 L49.5 15.5 L55.8 20.2 Z" fill="#48B9FF"/></g>`;
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#081C35"/>${mark.replace("%X", "128").replace("%Y", "160").replace("%S", "4")}</svg>`;
const apple = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#081C35"/>${mark.replace("%X", "80").replace("%Y", "128").replace("%S", "5.6")}</svg>`;

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, src, size] of [["icon-192.png", svg, 192], ["icon-512.png", svg, 512], ["maskable-512.png", maskable, 512], ["apple-touch-icon.png", apple, 180]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${src.replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: new URL(`../public/icons/${name}`, import.meta.url).pathname, omitBackground: true });
  console.log("wrote", name);
}
await browser.close();
