// Tire de la scène 3D les images fixes de src/assets/affiches : node design/affiches.mjs
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import sharp from "sharp";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const target = `${root}src/assets/affiches/`;
mkdirSync(target, { recursive: true });

/** Instant où chaque objet est montré. */
const OFFERS = { vitrine: 1.55, ecommerce: 2.4, mobile: 3.75 };
const SIZES = [
  ["", 1600, 900],
  ["-haut", 500, 1080],
];

const server = await createServer({
  root,
  configFile: false,
  server: { port: 4601 },
  logLevel: "warn",
});
await server.listen();
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
for (const [suffix, width, height] of SIZES) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1.5 });
  await page.goto("http://localhost:4601/design/affiches.html");
  await page.waitForFunction(() => "show" in window);
  for (const [name, time] of Object.entries(OFFERS)) {
    for (const [state, real] of [
      ["plan", false],
      ["reel", true],
    ]) {
      // L'image est lue juste après le dessin, avant que le navigateur ne l'efface.
      const data = await page.evaluate(
        ([at, on]) => {
          window.show(at, on);
          return document.querySelector("canvas").toDataURL("image/png");
        },
        [time, real],
      );
      await sharp(Buffer.from(data.split(",")[1], "base64"))
        .webp({ quality: 86 })
        .toFile(`${target}${name}-${state}${suffix}.webp`);
    }
  }
}
await browser.close();
await server.close();
