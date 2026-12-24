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
  await expect(page.getByRole("article").getByRole("heading")).toHaveText([
    "Site vitrine",
    "Site e-commerce",
    "App mobile",
  ]);
});

const film = (page: Page) => page.locator("[data-page]");

/** Fait défiler jusqu'à un instant du film, de 0 à 1. */
async function goTo(page: Page, time: number) {
  await page.evaluate((at) => {
    const section = document.querySelector<HTMLElement>("[data-film]");
    if (!section) throw new Error("Film absent");
    scrollTo({ top: (section.offsetHeight - innerHeight) * at, behavior: "instant" });
  }, time);
  await expect
    .poll(() => film(page).getAttribute("data-time").then(Number), { timeout: 15_000 })
    .toBeCloseTo(time, 2);
}

/** Couleur moyenne d'une zone de la scène, en fractions de la fenêtre. */
async function colorOf(page: Page, x: number, y: number, size = 0.1) {
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 };
  const image = await page.screenshot({
    clip: { x: width * x, y: height * y, width: width * size, height: height * size },
  });
  const { channels } = await sharp(image).stats();
  const [red = 0, green = 0, blue = 0] = channels.map(({ mean }) => mean);
  return { red, green, blue, light: (red + green + blue) / 3 };
}

test("le film passe du crépuscule à la ville en données, puis au noir", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 800, height: 500 });
  await page.goto("/");
  await expect(film(page)).toHaveAttribute("data-ready", "");
  await page.waitForTimeout(1500);

  const dusk = await colorOf(page, 0.02, 0.02);
  expect(dusk.red, "ciel chaud").toBeGreaterThan(dusk.blue);
  expect(dusk.light).toBeGreaterThan(80);

  await goTo(page, 0.66);
  const plan = await colorOf(page, 0.1, 0.25, 0.3);
  expect(plan.blue, "traits bleus").toBeGreaterThan(plan.red);
  expect(plan.light, "nuit").toBeLessThan(80);

  await goTo(page, 1);
  await expect
    .poll(async () => (await colorOf(page, 0.3, 0.3, 0.3)).light, { timeout: 15_000 })
    .toBeLessThan(8);
});

test("les phrases s'écrivent et s'effacent avec le défilement", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 800, height: 500 });
  await page.goto("/");
  await expect(film(page)).toHaveAttribute("data-ready", "");
  const written = (index: number) =>
    page
      .locator("[data-typed]")
      .nth(index)
      .locator("i.on")
      .allTextContents()
      .then((letters) => letters.join(""));

  // Le titre s'écrit seul, sans attendre un défilement.
  await expect.poll(() => written(0)).toBe("Votreidéeprendforme.");
  await goTo(page, 0.3);
  expect(await written(0)).toBe("");
  expect(await written(1)).toBe("Onpartdevotreactivité,tellequ'elleest.");
  await goTo(page, 0.4);
  expect(await written(1)).toBe("");
  // Une seule phrase est lue par les lecteurs d'écran, en entier.
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(
    "Votre idée prend forme.",
  );
});

test("la scène 3D s'installe ensuite dans le cadre des étapes", async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 900, height: 600 });
  await page.goto("/");
  await expect(film(page)).toHaveAttribute("data-ready", "");
  for (const [index, step] of (await page.locator("[data-step]").all()).entries()) {
    await step.evaluate((node) => {
      const { top, height } = node.getBoundingClientRect();
      scrollBy({ top: top + height / 2 - innerHeight * 0.55, behavior: "instant" });
    });
    await expect(page.locator("[data-steps-frame] canvas")).toBeVisible();
    await expect
      .poll(() => film(page).getAttribute("data-reading").then(Number), { timeout: 15_000 })
      .toBeCloseTo(index, 1);
  }
  await goTo(page, 0);
  await expect(page.locator("[data-film] canvas")).toBeVisible();
});

test("le texte de l'étape montrée est lisible, à côté ou au-dessous de l'image", async ({
  page,
}) => {
  await page.goto("/");
  for (const [width, height] of [
    [360, 740],
    [390, 844],
    [820, 1180],
    [1440, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const step of await page.locator("[data-step]").all()) {
      const clear = await step.evaluate((node) => {
        const box = node.getBoundingClientRect();
        // Même ligne de lecture que src/scripts/film.ts.
        const top = scrollY + box.top + box.height / 2 - innerHeight * 0.55;
        scrollTo({ top, behavior: "instant" });
        const frame = document.querySelector("[data-steps-frame]")?.getBoundingClientRect();
        const text = [...node.children].map((child) => child.getBoundingClientRect());
        return (
          frame !== undefined &&
          text.every(
            ({ top, right, bottom }) =>
              bottom <= innerHeight && (top >= frame.bottom || right <= frame.left),
          )
        );
      });
      expect(clear, `${String(width)} x ${String(height)}`).toBe(true);
    }
  }
});

test("le guide conseille une offre selon les besoins cochés", async ({ page }) => {
  await page.goto("/");
  const advice = page.locator(".result [data-advice]:visible h3");
  const next = page.locator(".result [data-next]:visible");
  await expect(advice).toHaveText("Site vitrine");
  await page.getByLabel("Vendre mes produits en ligne").check();
  await expect(advice).toHaveText("Site e-commerce");
  await expect(next).toHaveCount(0);
  await page.getByLabel("Envoyer des notifications").check();
  await expect(next).toContainText("App mobile");
  await page.getByLabel("Vendre mes produits en ligne").uncheck();
  await page.getByLabel("Présenter mon activité").uncheck();
  await expect(advice).toHaveText("App mobile");
  await page.locator(".result a:visible").click();
  await expect(page).toHaveURL(/offre=app-mobile/);
});

test("sans 3D, l'ouverture garde une image fixe et toutes les phrases", async ({ page }) => {
  await page.addInitScript(() => {
    // Le navigateur annonce la 3D, mais la carte graphique refuse.
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/");
  await expect(film(page)).not.toHaveAttribute("data-live", "");
  await expect(page.locator("[data-film] img")).toBeVisible();
  for (const letter of await page.locator("[data-typed] i").all()) {
    await expect(letter).toHaveCSS("opacity", "1");
  }
});

test("« réduire les animations » : images fixes, aucune 3D téléchargée", async ({ page }) => {
  const files: string[] = [];
  page.on("request", (request) => files.push(request.url()));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await expect(page.locator("[data-film] img")).toBeVisible();
  await expect(page.locator("canvas")).toBeHidden();
  expect(files.filter((url) => /stage|ville|soir|nuit/.test(url))).toEqual([]);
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
          .filter((node) => node.checkVisibility())
          .filter((node) => {
            const range = document.createRange();
            // La copie des phrases destinée aux lecteurs d'écran n'est pas affichée.
            range.selectNodeContents(node.querySelector("[data-typed]") ?? node);
            const { left, right } = range.getBoundingClientRect();
            return left < 0 || right > document.documentElement.clientWidth + 1;
          })
          .map((node) => node.textContent.trim()),
      );
      expect(cut, `${path} en ${String(width)} x ${String(height)}`).toEqual([]);
    }
  }
});

test("sur un très grand écran, la page grandit au lieu de se tasser au centre", async ({
  page,
}) => {
  await page.setViewportSize({ width: 2560, height: 1440 });
  await page.goto("/");
  await expect(page.locator("html")).toHaveCSS("font-size", /^22/);
});

test("démarrer un projet depuis une offre", async ({ page }) => {
  // Comme sur un téléphone en Wi-Fi, sans HTTPS : cette fonction du navigateur manque.
  await page.addInitScript(() => {
    Object.defineProperty(crypto, "randomUUID", { value: undefined });
  });
  await page.goto("/boutique/app-mobile");
  await page.locator("main").getByRole("link", { name: "Démarrer un projet" }).click();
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
