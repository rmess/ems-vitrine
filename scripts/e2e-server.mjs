// Serveur des tests navigateur : base neuve à chaque lancement, sans toucher à data-epure.db.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const database = "data-e2e.db";
for (const suffix of ["", "-shm", "-wal"]) rmSync(database + suffix, { force: true });

process.env.EMS_DATABASE_URL = `file:./${database}`;
process.env.EMS_OUT_DIR = "./dist-e2e";
process.env.EMDASH_ENCRYPTION_KEY = `emdash_enc_v1_${randomBytes(32).toString("base64url")}`;

for (const args of [
  ["node_modules/emdash/dist/cli/index.mjs", "seed", "seed/seed.json", "--database", database],
  ["node_modules/astro/bin/astro.mjs", "build"],
]) {
  const { status } = spawnSync(process.execPath, args, { stdio: "inherit" });
  if (status !== 0) process.exit(status ?? 1);
}
await import(new URL("../dist-e2e/server/entry.mjs", import.meta.url).href);
