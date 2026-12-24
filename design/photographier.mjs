// Photographie les écrans des objets 3D : node design/photographier.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import sharp from "sharp";

const here = new URL("./ecrans/", import.meta.url);
const target = new URL("../src/assets/scene/", import.meta.url);
const browser = await chromium.launch();

async function open(page, width, height, deviceScaleFactor) {
  const tab = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
  await tab.goto(new URL(page, here).href, { waitUntil: "networkidle" });
  await tab.evaluate(() => document.fonts.ready);
  return tab;
}
async function save(subject, name) {
  const image = await subject.screenshot({ omitBackground: true });
  await sharp(image)
    .webp({ quality: 90 })
    .toFile(fileURLToPath(new URL(`${name}.webp`, target)));
}

await save(await open("boutique.html", 1600, 1060, 1.25), "boutique");
await save(await open("app.html", 846, 604, 2), "app-dedans");
await save(await open("app.html?dehors", 420, 604, 2), "app-dehors");

// La page vitrine est photographiée élément par élément, avec sa place dans la page.
const site = await open("site.html", 1600, 1060, 1.25);
const layers = [];
for (const layer of await site.locator("[data-layer]").all()) {
  const name = await layer.getAttribute("data-layer");
  await site.evaluate((shown) => {
    for (const node of document.querySelectorAll("[data-layer]")) {
      node.style.visibility = node.dataset.layer === shown ? "visible" : "hidden";
    }
  }, name);
  const { x, y, width, height } = await layer.boundingBox();
  layers.push({ name, x, y, width, height });
  await save(layer, `site-${name}`);
}
writeFileSync(new URL("site.json", target), `${JSON.stringify(layers, null, 2)}\n`);
await browser.close();
