// Tire de la scène 3D les images fixes de l'accueil : node design/affiches.mjs
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import sharp from "sharp";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));

/** Nom, largeur, hauteur, instant, et true pour une vue des étapes. */
const IMAGES = [
  ["accueil", 1600, 900, 0, false],
  ["accueil-haut", 600, 1200, 0, false],
  ["plan", 800, 960, 1.1, true],
];

const server = await createServer({
  root,
  configFile: false,
  assetsInclude: ["**/*.bin"],
  server: { port: 4601 },
  logLevel: "warn",
});
await server.listen();
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
for (const [name, width, height, time, steps] of IMAGES) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1.5 });
  await page.goto("http://localhost:4601/design/affiches.html");
  await page.waitForFunction(() => "show" in window);
  // L'image est lue juste après le dessin, avant que le navigateur ne l'efface.
  const data = await page.evaluate(
    ([at, of]) => {
      window.show(at, of);
      return document.querySelector("canvas").toDataURL("image/png");
    },
    [time, steps],
  );
  await sharp(Buffer.from(data.split(",")[1], "base64"))
    .webp({ quality: 84 })
    .toFile(`${root}src/assets/offres/${name}.webp`);
}
await browser.close();
await server.close();
