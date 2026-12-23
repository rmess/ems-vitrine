import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PAGES = [
  "/",
  "/activites",
  "/activites/photographie",
  "/boutique",
  "/boutique/atelier-pain-au-levain",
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
  for (const path of ["/rien", "/activites/rien", "/boutique/rien"]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page introuvable" })).toBeVisible();
  }
});

test("la boutique se filtre par activité", async ({ page }) => {
  await page.goto("/boutique");
  await expect(page.getByRole("article")).toHaveCount(12);
  await page
    .getByRole("navigation", { name: "Filtrer par activité" })
    .getByRole("link", { name: "Ateliers cuisine" })
    .click();
  await expect(page.getByRole("article")).toHaveCount(2);
});

test("réserver, de la boutique à la confirmation", async ({ page }) => {
  await page.goto("/boutique/atelier-pain-au-levain");
  const add = page.getByRole("button", { name: /Ajouter/ });
  await add.click();
  await add.click();
  await page.getByRole("link", { name: "Voir le panier" }).click();

  await expect(page.locator("[data-total]")).toHaveText(/110,00/);
  await page.getByRole("button", { name: /^Retirer un/ }).click();
  await expect(page.locator("[data-total]")).toHaveText(/55,00/);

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
    localStorage.setItem("ems-panier", '{"disparue":1,"audit-de-site":1}');
  });
  await page.reload();
  await expect(page.getByText("n'est plus proposée")).toBeVisible();
  await expect(page.locator(".cart-line")).toHaveCount(1);
});

test("envoyer un message de contact", async ({ page }) => {
  await page.goto("/contact");
  await page.getByLabel("Nom").fill("Camille Durand");
  await page.getByLabel("E-mail").fill("camille@example.org");
  await page.getByLabel("Votre message").fill("Bonjour, faites-vous des ateliers en groupe ?");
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
      items: [{ slug: "site-vitrine-cinq-pages", quantity: 1 }],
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
