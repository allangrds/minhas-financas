import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as DbModule from "../db";
import { must } from "../domain/must";
import { openDb, type Db } from "../db";
import { users } from "../db/schema";
import * as actions from "./actions";
import * as ops from "./ops";

const state = vi.hoisted((): { db: unknown; me: number } => ({ db: null, me: 0 }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => {} }));
vi.mock("@/auth/session", () => ({
  requireUser: () => (state.me ? Promise.resolve({ id: state.me }) : Promise.reject(new Error("sem sessão"))),
  createSession: async () => {}, destroySession: async () => {},
}));
vi.mock("@/db", async (original) => ({ ...(await original<typeof DbModule>()), getDb: () => state.db }));

let db: Db;
let other: number;
const load = () => ops.loadData(db, state.me, "2026-12-22");
const category = () => must(load().categories.find((c) => c.type === "out")).id;
const newUser = (username: string) => db.insert(users).values({ username, name: username, passwordHash: "x" }).returning().get().id;

beforeEach(() => {
  state.db = db = openDb(":memory:");
  other = newUser("outra");
  state.me = newUser("eu");
});

describe("guia de primeiro acesso", () => {
  const done = () => Object.fromEntries(db.select().from(users).all().map((u) => [u.username, u.onboarded]));

  it("conclui só para quem está logado", async () => {
    await actions.finishOnboarding();
    expect(done()).toEqual({ eu: true, outra: false });
  });
  it("sem sessão é recusado", async () => {
    state.me = 0;
    await expect(actions.finishOnboarding()).rejects.toThrow("sem sessão");
    expect(done()).toEqual({ eu: false, outra: false });
  });
});

describe("tour das telas", () => {
  const seen = () => Object.fromEntries(db.select().from(users).all().map((u) => [u.username, u.toured]));

  it("marca só quem está logado", async () => {
    await actions.finishTour();
    expect(seen()).toEqual({ eu: true, outra: false });
  });
  it("sem sessão é recusado", async () => {
    state.me = 0;
    await expect(actions.finishTour()).rejects.toThrow("sem sessão");
    expect(seen()).toEqual({ eu: false, outra: false });
  });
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
    expect(must(load().categories.find((c) => c.id === id)).essential).toBe(false);
    const name = must(load().categories.find((c) => c.id === id)).name;
    await expect(actions.renameCategory(id, "Outro nome")).rejects.toThrow("sem sessão");
    expect(must(load().categories.find((c) => c.id === id)).name).toBe(name);
  });

  it("sem sessão não edita", async () => {
    const categoryId = category();
    ops.addEntry(db, { type: "out", name: "Luz", cents: 100, month: "2026-12", categoryId, userId: state.me });
    ops.saveCard(db, { name: "Nu", closeDay: 28, dueDay: 5 });
    ops.addPurchase(db, { cardId: load().cards[0].id, name: "TV", cents: 900, installments: 3, date: "2026-12-10", categoryId, userId: state.me });
    const goalId = ops.addGoal(db, { name: "Viagem", target: 1000, due: null }, "2026-12");
    ops.addMove(db, { goalId, month: "2026-12", cents: 100, withdraw: false, userId: state.me }, "2026-12");
    const before = load();
    const [entry, purchase, move] = [before.entries[0].id, before.purchases[0].id, before.moves[0].id];
    state.me = 0;
    await expect(actions.updateEntry(entry, { name: "X", cents: 5, month: "2026-12", categoryId })).rejects.toThrow("sem sessão");
    await expect(actions.updatePurchase(purchase, { name: "X", cents: 5, installments: 1, date: "2026-12-10", categoryId })).rejects.toThrow("sem sessão");
    await expect(actions.updateGoal(goalId, { name: "X", target: 5, initial: 0, due: null })).rejects.toThrow("sem sessão");
    await expect(actions.updateMove(move, { cents: 5, month: "2026-12", withdraw: false })).rejects.toThrow("sem sessão");
    expect({ ...load(), me: before.me }).toEqual(before);
  });
});

describe("conta recorrente", () => {
  const rent = () => ({ name: "Aluguel", cents: 100, categoryId: category() });
  const add = () => actions.addEntry({ type: "out", ...rent(), month: "2026-12", repeat: null });

  it("é de quem está logado, mesmo com envio adulterado", async () => {
    await actions.addEntry({ type: "out", ...rent(), month: "2026-12", repeat: null, userId: other } as never);
    expect(load().recurring.map((r) => r.userId)).toEqual([state.me]);
  });
  it("sem sessão não cria, não edita, não exclui nem converte", async () => {
    await add();
    ops.addEntry(db, { type: "out", ...rent(), month: "2026-12", userId: state.me });
    const before = load();
    const [id, entry] = [before.recurring[0].id, before.entries[0].id];
    const value = rent();
    state.me = 0;
    await expect(actions.updateOccurrence({ id, month: "2026-12" }, { ...value, cents: 5 }, "forward")).rejects.toThrow("sem sessão");
    await expect(actions.deleteOccurrence({ id, month: "2026-12" }, "one")).rejects.toThrow("sem sessão");
    await expect(actions.makeRecurring(entry, { ...value, month: "2026-12", repeat: null })).rejects.toThrow("sem sessão");
    expect({ ...load(), me: before.me }).toEqual(before);
  });
});
