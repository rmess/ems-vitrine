// Photographie l'écran du téléphone : node design/rue/telephone.mjs
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 390, height: 845 },
  deviceScaleFactor: 3,
});
await page.goto(new URL("telephone.html", import.meta.url).href, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: fileURLToPath(new URL("telephone.png", import.meta.url)) });
await browser.close();
