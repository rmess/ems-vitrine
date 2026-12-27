// Rend le site compilé accessible aux téléphones du même Wi-Fi, et affiche l'adresse à ouvrir.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
if (!existsSync(".env") || !existsSync("data-epure.db")) {
  console.error("Lancez d'abord : npm run setup");
  process.exit(1);
}

const addresses = Object.values(networkInterfaces())
  .flat()
  .filter((item) => item && item.family === "IPv4" && !item.internal)
  .map((item) => item.address);
if (addresses.length === 0) {
  console.error("Aucun réseau trouvé. Connectez l'ordinateur au Wi-Fi, puis relancez.");
  process.exit(1);
}
// Les réseaux domestiques d'abord : un VPN ou Docker peut ajouter d'autres adresses.
addresses.sort((a, b) => Number(b.startsWith("192.168.")) - Number(a.startsWith("192.168.")));

const port = process.env.PORT ?? "4321";
const url = `http://${addresses[0]}:${port}`;
process.env.HOST = "0.0.0.0";
process.env.PORT = port;
process.env.EMDASH_SITE_URL = url;
process.loadEnvFile(".env");

console.log("Compilation du site…");
const { status } = spawnSync(process.execPath, ["node_modules/astro/bin/astro.mjs", "build"], {
  stdio: ["ignore", "ignore", "inherit"],
});
if (status !== 0) process.exit(status ?? 1);

await import(new URL("../dist/server/entry.mjs", import.meta.url).href);
console.log(`\nSur le téléphone, ouvrez : ${url}`);
for (const other of addresses.slice(1)) {
  console.log(`Si la page ne s'ouvre pas, essayez : http://${other}:${port}`);
}
console.log("Ctrl + C pour arrêter.\n");
