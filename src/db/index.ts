import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { mkdirSync } from "node:fs";
import path from "node:path";
import * as schema from "./schema";

export type Db = BetterSQLite3Database<typeof schema>;

export const dataDir = () => path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR ?? "data");
export const dbPath = () => path.join(dataDir(), "financas.db");

const INITIAL = {
  in: ["Salário", "Extra", "Investimentos"],
  out: ["Moradia", "Alimentação", "Transporte", "Lazer", "Saúde"],
} as const;

export function openDb(file: string): Db {
  if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.resolve(/*turbopackIgnore: true*/ "drizzle") });
  // dados iniciais, só em banco novo
  if (!db.select().from(schema.settings).get()) {
    db.transaction((tx) => {
      tx.insert(schema.settings).values({ id: 1, limitPct: 70 }).run();
      for (const type of ["in", "out"] as const)
        for (const name of INITIAL[type]) tx.insert(schema.categories).values({ type, name }).run();
    });
  }
  return db;
}

const globalDb = globalThis as unknown as { financasDb?: Db };
export const getDb = () => (globalDb.financasDb ??= openDb(dbPath()));
