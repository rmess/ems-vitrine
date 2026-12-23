import { fileURLToPath } from "node:url";
import node from "@astrojs/node";
import react from "@astrojs/react";
import { defineConfig } from "astro/config";
import emdash, { local } from "emdash/astro";
import { sqlite } from "emdash/db";

/** Plugin maison : enregistre les commandes et les messages, consultables dans l'admin. */
const commandes = {
  id: "commandes",
  version: "0.1.0",
  format: "native",
  entrypoint: fileURLToPath(new URL("./src/plugins/commandes/index.ts", import.meta.url)),
  adminPages: [
    { path: "/commandes", label: "Commandes", icon: "list" },
    { path: "/messages", label: "Messages", icon: "envelope" },
  ],
};

export default defineConfig({
  output: "server",
  // Les tests navigateur compilent à part pour ne pas écraser dist/.
  outDir: process.env.EMS_OUT_DIR ?? "./dist",
  adapter: node({ mode: "standalone" }),
  integrations: [
    react(),
    emdash({
      database: sqlite({ url: process.env.EMS_DATABASE_URL ?? "file:./data-studio.db" }),
      storage: local({ directory: "./uploads", baseUrl: "/_emdash/api/media/file" }),
      plugins: [commandes],
      // Polices système dans l'admin : aucun téléchargement chez Google au démarrage.
      fonts: false,
    }),
  ],
  // Les gros fichiers viennent de l'admin EmDash (environ 4 Mo) ; le site public ne les charge pas.
  vite: { build: { chunkSizeWarningLimit: 4500 } },
  devToolbar: { enabled: false },
});
