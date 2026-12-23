import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/** Bruit du rendu logiciel de Chromium sans écran : le site ne lit jamais les pixels du canvas. */
const DRIVER_NOISE = /GL Driver Message .*GPU stall due to ReadPixels/;

const PAGES = [
  "/",
  "/boutique",
  "/boutique/site-ecommerce",
  "/panier",
  "/contact",
  "/a-propos",
  "/mentions-legales",
];

for (const path of PAGES) {
  test(`${path} s'affiche sans erreur et reste accessible`, async ({ page }) => {
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("console", (message) => {
      if (DRIVER_NOISE.test(message.text())) return;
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

test("l'accueil présente les trois offres, dans l'ordre", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("[data-shape] h2")).toHaveText([
    "Site vitrine",
    "Site e-commerce",
    "App mobile",
  ]);
  await expect(page.locator("[data-stage][data-live]")).toBeVisible();
});

test("sans WebGL, des dessins fixes remplacent l'animation", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/");
  await expect(page.locator(".still svg")).toHaveCount(3);
  await expect(page.locator(".still svg").first()).toBeVisible();
});

test("« réduire les animations » arrête le mouvement continu", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const original = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => {
      document.documentElement.dataset["frames"] = String(
        Number(document.documentElement.dataset["frames"] ?? 0) + 1,
      );
      return original(callback);
    };
  });
  await page.goto("/");
  await expect(page.locator("[data-stage][data-live]")).toBeVisible();
  await page.waitForTimeout(800);
  const frames = await page.evaluate(() => Number(document.documentElement.dataset["frames"] ?? 0));
  expect(frames).toBeGreaterThan(0);
  expect(frames).toBeLessThan(5);
});

test("commander, des offres à la confirmation", async ({ page }) => {
  await page.goto("/boutique/site-ecommerce");
  const add = page.getByRole("button", { name: /Ajouter/ });
  await add.click();
  await add.click();
  await page.getByRole("link", { name: "Voir le panier" }).click();

  await expect(page.locator("[data-total]")).toHaveText(/^5\s800\s€$/);
  await page.getByRole("button", { name: /^Retirer un/ }).click();
  await expect(page.locator("[data-total]")).toHaveText(/^2\s900\s€$/);

  await page.getByRole("button", { name: "Envoyer la demande" }).click();
  await expect(page.getByText("Indiquez votre nom")).toBeVisible();
  await expect(page.getByLabel("Nom")).toBeFocused();

  await page.getByLabel("Nom").fill("Camille Durand");
  await page.getByLabel("E-mail").fill("camille@example.org");
  await page.getByRole("button", { name: "Envoyer la demande" }).click();

  await expect(page.getByRole("heading", { name: "Demande envoyée" })).toBeFocused();
  await expect(page.locator("[data-reference]")).toHaveText(/^EMS-[0-9A-F]{8}$/);
  await expect(page.locator("[data-cart-count]")).toHaveText("0");
});

test("une offre retirée du catalogue quitte le panier", async ({ page }) => {
  await page.goto("/panier");
  await page.evaluate(() => {
    localStorage.setItem("ems-panier", '{"disparue":1,"app-mobile":1}');
  });
  await page.reload();
  await expect(page.getByText("n'est plus proposée")).toBeVisible();
  await expect(page.locator(".cart-line")).toHaveCount(1);
});

test("envoyer un message de contact", async ({ page }) => {
  await page.goto("/contact");
  await page.getByLabel("Nom").fill("Camille Durand");
  await page.getByLabel("E-mail").fill("camille@example.org");
  await page.getByLabel("Votre message").fill("Bonjour, je voudrais refaire mon site.");
  await page.getByRole("button", { name: "Envoyer le message" }).click();
  await expect(page.getByRole("heading", { name: "Message envoyé" })).toBeFocused();
});

test("l'API refuse un prix falsifié et protège les commandes", async ({ request }) => {
  const api = "/_emdash/api/plugins/commandes";
  const headers = { "X-EmDash-Request": "1" };
  const forged = await request.post(`${api}/commander`, {
    headers,
    data: {
      requestId: crypto.randomUUID(),
      name: "Camille Durand",
      email: "camille@example.org",
      items: [{ slug: "site-vitrine", quantity: 1 }],
      expectedTotalCents: 100,
    },
  });
  expect(forged.status()).toBe(409);

  const admin = await request.post(`${api}/admin`, {
    headers,
    data: { type: "page_load", page: "/commandes" },
  });
  expect(admin.status()).toBe(401);
});
