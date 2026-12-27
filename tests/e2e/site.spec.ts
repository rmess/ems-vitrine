import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import sharp from "sharp";

const PAGES = [
  "/",
  "/boutique",
  "/boutique/site-ecommerce",
  "/contact",
  "/a-propos",
  "/mentions-legales",
];

for (const path of PAGES) {
  test(`${path} s'affiche sans erreur et reste accessible`, async ({ page }) => {
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("console", (message) => {
      // Le rendu sans carte graphique des tests signale ses propres lenteurs.
      if (message.text().includes("GL Driver Message")) return;
      if (["error", "warning"].includes(message.type())) problems.push(message.text());
    });

    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map(({ id, nodes }) => `${id} : ${nodes[0]?.html}`)).toEqual([]);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
    expect(problems).toEqual([]);
  });
}

test("une adresse inconnue répond 404", async ({ page }) => {
  for (const path of ["/rien", "/boutique/rien"]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
  }
});

test("aucun prix ni panier sur le site", async ({ page }) => {
  for (const path of [...PAGES, "/boutique/site-vitrine", "/boutique/app-mobile"]) {
    await page.goto(path);
    await expect(page.locator("body")).not.toContainText(/€|\bprix\b|\btarif/i);
    await expect(page.locator('a[href*="panier"]')).toHaveCount(0);
  }
  expect((await page.goto("/panier"))?.status()).toBe(404);
});

test("le menu tient dans l'en-tête, sans déborder, dès 320 px", async ({ page }) => {
  await page.goto("/boutique");
  for (const width of [320, 360, 390, 480]) {
    await page.setViewportSize({ width, height: 740 });
    const fits = await page.locator("body > header").evaluate((header) => {
      const limit = header.getBoundingClientRect();
      const brand = header.querySelector(".brand")?.getBoundingClientRect();
      const links = [...header.querySelectorAll("nav a")].map((link) =>
        link.getBoundingClientRect(),
      );
      return (
        document.documentElement.scrollWidth <= innerWidth &&
        links.every(
          ({ top, bottom, left, right }) =>
            top >= limit.top &&
            bottom <= limit.bottom &&
            left > (brand?.right ?? Infinity) &&
            right <= innerWidth,
        )
      );
    });
    expect(fits, `largeur ${String(width)}`).toBe(true);
  }
});

test("l'accueil présente les trois offres, dans l'ordre", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("[data-offer] h2")).toHaveText([
    "Site vitrine",
    "Site e-commerce",
    "App mobile",
  ]);
});

/** Fait défiler jusqu'à un instant de la scène : 1,5 est le milieu de la première offre. */
async function goTo(page: Page, time: number) {
  await page.evaluate((at) => {
    const section = document.querySelectorAll<HTMLElement>("[data-scene]")[Math.floor(at)];
    if (!section) throw new Error("Section absente");
    const top = section.offsetTop + section.offsetHeight * (at % 1);
    scrollTo({ top, behavior: "instant" });
  }, time);
  await expect
    .poll(() => page.locator("[data-journey]").getAttribute("data-time").then(Number))
    .toBeCloseTo(time, 1);
}

/** Couleur moyenne d'une petite zone de l'écran, en fraction de la fenêtre. */
async function colorAt(page: Page, x: number, y: number) {
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  const image = await page.screenshot({
    clip: { x: width * x, y: height * y, width: 12, height: 12 },
  });
  const { channels } = await sharp(image).stats();
  return channels.slice(0, 3).map(({ mean }) => mean);
}

test("la scène 3D suit le défilement, du plan bleu à l'objet réel", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 800, height: 500 });
  await page.goto("/");
  await expect(page.locator("[data-journey]")).toHaveAttribute("data-ready", "");
  for (const offer of [1, 2, 3]) {
    await goTo(page, offer + 0.02);
    const [red = 255, , blue = 0] = await colorAt(page, 0.5, 0.96);
    expect(blue - red, "plan bleu").toBeGreaterThan(150);
    await goTo(page, offer + 0.45);
    await expect.poll(async () => Math.max(...(await colorAt(page, 0.5, 0.96)))).toBeLessThan(60);
    await expect(page.locator("[data-offer]").nth(offer - 1)).toBeInViewport();
  }
});

test("la couleur du casque se choisit, au clavier aussi", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 800, height: 500 });
  await page.goto("/");
  await expect(page.locator("[data-journey]")).toHaveAttribute("data-ready", "");
  await goTo(page, 2.45);
  const before = await page.screenshot({ clip: { x: 400, y: 100, width: 380, height: 300 } });
  await page.getByRole("radio", { name: "Craie" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Corail" })).toBeChecked();
  const red = async (image: Buffer) => {
    const { channels } = await sharp(image).stats();
    return (channels[0]?.mean ?? 0) - (channels[2]?.mean ?? 0);
  };
  const yellow = await red(before);
  // La page jaune devient rose pâle : l'écart entre rouge et bleu diminue nettement.
  await expect
    .poll(async () =>
      red(await page.screenshot({ clip: { x: 400, y: 100, width: 380, height: 300 } })),
    )
    .toBeLessThan(yellow - 20);
});

test("sans 3D, chaque offre garde une image fixe", async ({ page }) => {
  await page.addInitScript(() => {
    // Le navigateur annonce la 3D, mais la carte graphique refuse.
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/");
  await expect(page.locator("[data-journey]")).not.toHaveAttribute("data-live", "");
  for (const still of await page.locator(".still img").all()) {
    await still.scrollIntoViewIfNeeded();
    await expect(still).toBeVisible();
    await expect
      .poll(() => still.evaluate((n: HTMLImageElement) => n.naturalWidth))
      .toBeGreaterThan(0);
  }
});

test("« réduire les animations » : images fixes, aucune 3D téléchargée", async ({ page }) => {
  const scripts: string[] = [];
  page.on("request", (request) => scripts.push(request.url()));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("[data-offer]")).toHaveCount(3);
  await expect(page.locator(".still").first()).toBeVisible();
  await expect(page.locator("canvas")).toBeHidden();
  expect(scripts.filter((url) => url.includes("stage"))).toEqual([]);
});

test("titres et boutons restent entiers sur toutes les tailles d'écran", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of ["/", "/boutique", "/boutique/site-ecommerce", "/contact"]) {
    await page.goto(path);
    for (const [width, height] of [
      [320, 640],
      [360, 740],
      [820, 1180],
      [1280, 640],
      [2560, 1300],
      [3440, 1440],
    ] as const) {
      await page.setViewportSize({ width, height });
      const cut = await page.evaluate(() =>
        [...document.querySelectorAll("h1, h2, h3, .button")]
          .filter((node) => {
            const range = document.createRange();
            range.selectNodeContents(node);
            const { left, right } = range.getBoundingClientRect();
            return left < 0 || right > document.documentElement.clientWidth + 1;
          })
          .map((node) => node.textContent.trim()),
      );
      expect(cut, `${path} en ${String(width)} x ${String(height)}`).toEqual([]);
    }
  }
});

test("démarrer un projet depuis une offre", async ({ page }) => {
  // Comme sur un téléphone en Wi-Fi, sans HTTPS : cette fonction du navigateur manque.
  await page.addInitScript(() => {
    Object.defineProperty(crypto, "randomUUID", { value: undefined });
  });
  await page.goto("/boutique/app-mobile");
  await page.getByRole("link", { name: "Démarrer un projet" }).click();
  await expect(page.getByLabel("Votre projet")).toHaveValue("App mobile");

  await page.getByRole("button", { name: "Envoyer le message" }).click();
  await expect(page.getByText("Indiquez votre nom")).toBeVisible();
  await expect(page.getByLabel("Nom")).toBeFocused();

  await page.getByLabel("Nom").fill("Camille Durand");
  await page.getByLabel("E-mail").fill("camille@example.org");
  await page.getByLabel("Votre message").fill("Bonjour, je voudrais créer une app.");
  await page.getByRole("button", { name: "Envoyer le message" }).click();
  await expect(page.getByRole("heading", { name: "Message envoyé" })).toBeFocused();
});

test("une offre inconnue dans l'adresse laisse le choix ouvert", async ({ page }) => {
  await page.goto("/contact?offre=rien");
  await expect(page.getByLabel("Votre projet")).toHaveValue("");
});

test("l'API refuse une saisie invalide et protège les messages", async ({ request }) => {
  const api = "/_emdash/api/plugins/messages";
  const headers = { "X-EmDash-Request": "1" };
  const invalid = await request.post(`${api}/contact`, {
    headers,
    data: { requestId: crypto.randomUUID(), name: "", email: "non", message: "" },
  });
  expect(invalid.status()).toBe(422);

  const admin = await request.post(`${api}/admin`, {
    headers,
    data: { type: "page_load", page: "/messages" },
  });
  expect(admin.status()).toBe(401);
});
