import { beforeEach, describe, expect, it, vi } from "vitest";
import { openDb, type Db } from "../db";
import { users } from "../db/schema";
import * as actions from "./actions";
import * as ops from "./ops";

const state = vi.hoisted(() => ({ db: null as unknown, me: 0 }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => {} }));
vi.mock("@/auth/session", () => ({
  requireUser: async () => { if (!state.me) throw new Error("sem sessão"); return { id: state.me }; },
  createSession: async () => {}, destroySession: async () => {},
}));
vi.mock("@/db", async (original) => ({ ...(await original<typeof import("../db")>()), getDb: () => state.db }));

let db: Db;
let other: number;
const load = () => ops.loadData(db, state.me, "2026-12-22");
const category = () => load().categories.find((c) => c.type === "out")!.id;
const newUser = (username: string) => db.insert(users).values({ username, name: username, passwordHash: "x" }).returning().get().id;

beforeEach(() => {
  state.db = db = openDb(":memory:");
  other = newUser("outra");
  state.me = newUser("eu");
});

describe("o responsável é quem está logado", () => {
  // simula um envio adulterado, com o usuário de outra pessoa
  const spoof = <T,>(input: T) => ({ ...input, userId: other }) as T;

  it("em entrada, compra no cartão, valor inicial da fatura e aporte", async () => {
    await actions.addEntry(spoof({ type: "out" as const, name: "Luz", cents: 100, month: "2026-12", categoryId: category() }));
    await actions.saveCard(spoof({ name: "Nu", closeDay: 28, dueDay: 5, initial: { cents: 500, month: "2026-12", userId: other } }));
    await actions.addPurchase(spoof({ cardId: load().cards[0].id, name: "TV", cents: 900, installments: 3, date: "2026-12-10", categoryId: category() }));
    const goal = ops.addGoal(db, { name: "Viagem", target: 1000, due: null }, "2026-01");
    await actions.addMove(spoof({ goalId: goal, month: "2026-01", cents: 100, withdraw: false }));
    const { entries, purchases, moves } = load();
    expect([...entries, ...purchases, ...moves].map((x) => x.userId)).toEqual([state.me, state.me, state.me, state.me]);
  });

  it("sem sessão nada é gravado", async () => {
    const id = category();
    state.me = 0;
    await expect(actions.addEntry({ type: "out", name: "Luz", cents: 100, month: "2026-12", categoryId: id })).rejects.toThrow("sem sessão");
    expect(db.select().from(users).all()).toHaveLength(2);
    expect(load().entries).toEqual([]);
    await expect(actions.setCategoryEssential(id, true)).rejects.toThrow("sem sessão");
    expect(load().categories.find((c) => c.id === id)!.essential).toBe(false);
    const name = load().categories.find((c) => c.id === id)!.name;
    await expect(actions.renameCategory(id, "Outro nome")).rejects.toThrow("sem sessão");
    expect(load().categories.find((c) => c.id === id)!.name).toBe(name);
  });
});
