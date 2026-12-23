// Photographie les écrans des appareils : node design/ecrans/photographier.mjs
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const SCREENS = [
  ["site.html", "site.png", 1366, 1000, 2],
  ["boutique.html", "boutique.png", 1366, 1000, 2],
  ["app.html", "app-dedans.png", 846, 604, 3],
  ["app.html?dehors", "app-dehors.png", 420, 604, 3],
];
const here = new URL("./", import.meta.url);

const browser = await chromium.launch();
for (const [page, image, width, height, deviceScaleFactor] of SCREENS) {
  const tab = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
  await tab.goto(new URL(page, here).href, { waitUntil: "networkidle" });
  await tab.evaluate(() => document.fonts.ready);
  await tab.screenshot({ path: fileURLToPath(new URL(image, here)) });
}
await browser.close();
