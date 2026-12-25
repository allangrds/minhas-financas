import Database from "better-sqlite3";
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const files = readdirSync("drizzle").filter((f) => f.endsWith(".sql")).sort();
const apply = (db: Database.Database, file: string) => {
  for (const statement of readFileSync(`drizzle/${file}`, "utf8").split("--> statement-breakpoint")) db.exec(statement);
};

describe("migrações dos guias", () => {
  it("mantém os dados e considera que quem já usava o app passou pelo guia", () => {
    const db = new Database(":memory:");
    const at = files.findIndex((f) => f.startsWith("0006"));
    expect(at).toBe(6);
    for (const file of files.slice(0, at)) apply(db, file);
    db.exec("INSERT INTO users (username, name, password_hash) VALUES ('a', 'Ana', 'hash')");
    apply(db, files[at]);
    expect(db.prepare("SELECT username, name, password_hash, onboarded FROM users").all())
      .toEqual([{ username: "a", name: "Ana", password_hash: "hash", onboarded: 1 }]);
    db.exec("INSERT INTO users (username, name, password_hash) VALUES ('b', 'Bia', 'hash')");
    expect(db.prepare("SELECT onboarded FROM users WHERE username = 'b'").get()).toEqual({ onboarded: 0 });
  });

  it("o tour das telas também não aparece para quem já existia", () => {
    const db = new Database(":memory:");
    const at = files.findIndex((f) => f.startsWith("0007"));
    expect(at).toBe(7);
    for (const file of files.slice(0, at)) apply(db, file);
    db.exec("INSERT INTO users (username, name, password_hash) VALUES ('a', 'Ana', 'hash')");
    apply(db, files[at]);
    db.exec("INSERT INTO users (username, name, password_hash) VALUES ('b', 'Bia', 'hash')");
    expect(db.prepare("SELECT username, toured FROM users ORDER BY id").all())
      .toEqual([{ username: "a", toured: 1 }, { username: "b", toured: 0 }]);
  });
});

describe("migração das contas recorrentes", () => {
  it("só acrescenta tabelas: os lançamentos continuam como estavam", () => {
    const db = new Database(":memory:");
    const at = files.findIndex((f) => f.startsWith("0008"));
    expect(at).toBe(8);
    for (const file of files.slice(0, at)) apply(db, file);
    db.exec("INSERT INTO users (username, name, password_hash) VALUES ('a', 'Ana', 'hash')");
    db.exec("INSERT INTO categories (type, name) VALUES ('out', 'Moradia')");
    db.exec("INSERT INTO entries (type, name, cents, month, category_id, user_id) VALUES ('out', 'Aluguel', 100, '2026-12', 1, 1)");
    const before = db.prepare("SELECT * FROM entries").all();
    apply(db, files[at]);
    expect(db.prepare("SELECT * FROM entries").all()).toEqual(before);
    for (const table of ["recurrences", "recurrence_changes", "recurrence_exceptions"])
      expect(db.prepare(`SELECT count(*) AS n FROM ${table}`).get()).toEqual({ n: 0 });
  });
});
