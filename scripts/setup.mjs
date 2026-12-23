// Prépare une copie locale : clé de chiffrement, puis contenu d'exemple.
// Relancer le script est sans danger : rien d'existant n'est remplacé.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const envFile = fileURLToPath(new URL("../.env", import.meta.url));

if (existsSync(envFile)) {
  console.log(".env existe déjà, il est conservé.");
} else {
  const key = `emdash_enc_v1_${randomBytes(32).toString("base64url")}`;
  writeFileSync(envFile, `EMDASH_ENCRYPTION_KEY=${key}\nEMDASH_SITE_URL=http://localhost:4321\n`, {
    mode: 0o600,
  });
  console.log(".env créé avec une nouvelle clé de chiffrement.");
}

const cli = fileURLToPath(new URL("../node_modules/emdash/dist/cli/index.mjs", import.meta.url));
const seed = spawnSync(
  process.execPath,
  [cli, "seed", "seed/seed.json", "--database", "data-studio.db"],
  {
    cwd: root,
    stdio: "inherit",
  },
);
process.exit(seed.status ?? 1);
