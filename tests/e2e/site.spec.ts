import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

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
  await expect(page.locator("[data-offer] h2")).toHaveText([
    "Site vitrine",
    "Site e-commerce",
    "App mobile",
  ]);
});

test("les séquences avancent avec le défilement", async ({ page }) => {
  await page.goto("/");
  const scenes = page.locator("[data-scene]");
  await expect(scenes).toHaveCount(3);
  for (const scene of await scenes.all()) {
    // Fin de la scène : son bas touche le bas de l'écran.
    await scene.evaluate((node) => node.scrollIntoView({ block: "end", behavior: "instant" }));
    await expect(scene).toHaveAttribute("data-ready", "");
    await expect
      .poll(() => scene.evaluate((node) => Number(node.style.getPropertyValue("--progress"))))
      .toBeGreaterThan(0.99);
    await expect(scene.locator("[data-offer]")).toHaveCSS("opacity", "1");
  }
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});

test("les séquences ne traînent pas sur un appareil lent", async ({ page }) => {
  // Une image affichée toutes les 400 ms.
  await page.addInitScript(() => {
    window.requestAnimationFrame = (callback) =>
      window.setTimeout(() => {
        callback(performance.now());
      }, 400);
  });
  await page.goto("/");
  const scene = page.locator("[data-scene]").first();
  await scene.evaluate((node) => node.scrollIntoView({ block: "end", behavior: "instant" }));
  await expect
    .poll(() => scene.evaluate((node) => Number(node.style.getPropertyValue("--progress"))), {
      timeout: 3000,
    })
    .toBeGreaterThan(0.99);
});

test("sur un très grand écran, la page grandit au lieu de se tasser au centre", async ({
  page,
}) => {
  const share = () =>
    page.locator("h1").evaluate((node) => node.getBoundingClientRect().left / innerWidth);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const usual = await share();
  await page.setViewportSize({ width: 2560, height: 1440 });
  expect(await share()).toBeCloseTo(usual, 1);
  await expect(page.locator("html")).toHaveCSS("font-size", /^22/);
});

test("« réduire les animations » : images fixes, textes visibles, aucune séquence", async ({
  page,
}) => {
  const frames: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/film/")) frames.push(request.url());
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  for (const offer of await page.locator("[data-offer]").all()) {
    await expect(offer).toHaveCSS("opacity", "1");
  }
  expect(frames).toEqual([]);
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
