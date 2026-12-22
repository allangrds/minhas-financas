// Copia o banco para data/backups e mantém as 30 cópias mais recentes.
import Database from "better-sqlite3";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";
import { dataDir, dbPath } from "../src/db";

if (existsSync(dbPath())) {
  const dir = path.join(dataDir(), "backups");
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `financas-${new Date().toISOString().replace(/[:.]/g, "-")}.db`);
  const db = new Database(dbPath(), { readonly: true });
  await db.backup(file);
  db.close();
  for (const old of readdirSync(dir).filter((f) => f.endsWith(".db")).sort().slice(0, -30)) rmSync(path.join(dir, old));
  console.log(`Backup: ${file}`);
}
