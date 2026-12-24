import { defineConfig, devices } from "@playwright/test";

const PORT = 4399;
const baseURL = `http://localhost:${PORT}`;

// Les tests tournent sur la version compilée, avec une base à part (data-e2e.db).
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env["CI"]),
  reporter: "list",
  use: {
    baseURL,
    // Les machines de test n'ont pas de carte graphique : la 3D est calculée par le processeur.
    launchOptions: { args: ["--enable-unsafe-swiftshader"] },
    locale: "fr-FR",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "ordinateur", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "node scripts/e2e-server.mjs",
    url: baseURL,
    env: { PORT: String(PORT), HOST: "localhost", EMDASH_SITE_URL: baseURL },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
