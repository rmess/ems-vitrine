import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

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

test("l'en-tête est sombre sur les scènes, clair sur les pages de texte", async ({ page }) => {
  await page.goto("/");
  const header = page.locator("body > header");
  await expect(header).toHaveClass(/dark/);
  await page.locator('[data-scene="duo"]').evaluate((node) => {
    node.scrollIntoView({ block: "start", behavior: "instant" });
  });
  await expect(header).toHaveClass(/dark/);
  await page.locator("#compris").evaluate((node) => {
    node.scrollIntoView({ block: "start", behavior: "instant" });
  });
  await expect(header).not.toHaveClass(/dark/);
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
    page
      .locator("header .brand")
      .evaluate((node) => node.getBoundingClientRect().left / innerWidth);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const usual = await share();
  await page.setViewportSize({ width: 2560, height: 1440 });
  expect(await share()).toBeCloseTo(usual, 1);
  await expect(page.locator("html")).toHaveCSS("font-size", /^22/);
});

test("le texte d'une offre ne recouvre jamais l'objet filmé", async ({ page }) => {
  await page.goto("/");
  for (const [width, height, top] of [
    [1280, 640, 0.34],
    [1440, 900, 0.34],
    [1920, 960, 0.34],
    [3440, 1440, 0.34],
    [820, 1180, 0.36],
    [390, 844, 0.39],
    [360, 740, 0.39],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const scene of await page.locator("[data-scene]").all()) {
      await scene.evaluate((node) => node.scrollIntoView({ block: "end", behavior: "instant" }));
      await expect(scene.locator("[data-offer]")).toHaveCSS("opacity", "1");
      const bottom = await scene
        .locator("[data-offer] .actions")
        .evaluate((node) => node.getBoundingClientRect().bottom / innerHeight);
      expect(bottom, `${String(width)} x ${String(height)}`).toBeLessThanOrEqual(top);
    }
  }
});

test("dans la page des offres, le texte reste au-dessus de l'objet", async ({ page }) => {
  await page.goto("/boutique");
  for (const width of [360, 390, 430, 820, 1024, 1440, 2560]) {
    await page.setViewportSize({ width, height: Math.round(width * (width < 1000 ? 2 : 0.6)) });
    for (const card of await page.getByRole("article").all()) {
      const image = card.locator("img");
      await expect(image).toHaveJSProperty("complete", true);
      const gap = await card.evaluate((node) => {
        const img = node.querySelector("img");
        const actions = node.querySelector(".actions");
        if (!img || !actions) return -1;
        const box = img.getBoundingClientRect();
        // Hauteur réelle de l'image recadrée, puis place du haut de l'objet dans cette image.
        const ratio = img.naturalHeight / img.naturalWidth;
        const drawn = Math.max(box.height, box.width * ratio);
        const shift = (box.height - drawn) * 0.42;
        const object = box.top + shift + drawn * (ratio > 1 ? 0.39 : 0.34);
        return object - actions.getBoundingClientRect().bottom;
      });
      expect(gap, `largeur ${String(width)}`).toBeGreaterThanOrEqual(0);
    }
  }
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

test("démarrer un projet depuis une offre", async ({ page }) => {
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
