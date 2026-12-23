/** Photographie `ecrans.html` et écrit les images des maquettes dans `src/assets`. */
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1280, height: 900 },
  deviceScaleFactor: 2,
});
await page.goto(new URL("ecrans.html", import.meta.url).href);
await page.evaluate(() => document.fonts.ready);
for (const id of ["vitrine", "ecommerce", "sejour", "dates"]) {
  const shot = await page.locator(`#${id}`).screenshot();
  await sharp(shot)
    .webp({ quality: 84 })
    .toFile(at(`../src/assets/${id}.webp`));
  await sharp(shot)
    .resize({ width: id === "vitrine" || id === "ecommerce" ? 1280 : 390 })
    .webp({ quality: 84 })
    .toFile(at(`../src/assets/${id}-petit.webp`));
}
await browser.close();
await sharp(at("images/crepuscule.jpg"))
  .webp({ quality: 84 })
  .toFile(at("../src/assets/crepuscule.webp"));
