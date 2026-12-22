import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "../db";
import { users } from "../db/schema";
import * as ops from "./ops";
import { parcels } from "../domain/cards";
import { monthIndex } from "../domain/format";

let db: Db;
let me: number;
const load = () => ops.loadData(db, me, "2026-12-22");
const outCategory = () => load().categories.find((c) => c.type === "out")!.id;

beforeEach(() => {
  db = openDb(":memory:");
  me = db.insert(users).values({ username: "a", name: "Allan", passwordHash: "x" }).returning().get().id;
});

describe("operações", () => {
  it("começa vazio, com categorias e limite", () => {
    expect(load()).toMatchObject({ entries: [], cards: [], goals: [], limitPct: 70 });
    expect(load().categories).toHaveLength(8);
  });
  it("marca e desmarca uma categoria de saída como essencial", () => {
    const id = outCategory();
    expect(load().categories.every((c) => c.essential === false)).toBe(true);
    ops.setCategoryEssential(db, id, true);
    expect(load().categories.find((c) => c.id === id)!.essential).toBe(true);
    ops.setCategoryEssential(db, id, false);
    expect(load().categories.find((c) => c.id === id)!.essential).toBe(false);
    const inCategory = load().categories.find((c) => c.type === "in")!.id;
    expect(() => ops.setCategoryEssential(db, inCategory, true)).toThrow("saída");
    expect(() => ops.setCategoryEssential(db, 9999, true)).toThrow("saída");
  });
  it("categoria criada depois começa como não essencial", () => {
    const id = ops.addCategory(db, "out", "Farmácia");
    expect(load().categories.find((c) => c.id === id)!.essential).toBe(false);
  });
  it("renomeia uma categoria e mantém os lançamentos nela", () => {
    const id = outCategory();
    ops.addEntry(db, { type: "out", name: "Luz", cents: 100, month: "2026-12", categoryId: id, userId: me });
    ops.renameCategory(db, id, "  Casa e contas ");
    expect(load().categories.find((c) => c.id === id)!.name).toBe("Casa e contas");
    expect(load().entries[0].categoryId).toBe(id);
    ops.renameCategory(db, id, "casa e contas");
    expect(load().categories.find((c) => c.id === id)!.name).toBe("casa e contas");
  });
  it("não renomeia para vazio, longo, repetido no mesmo tipo ou categoria que não existe", () => {
    const [a, b] = load().categories.filter((c) => c.type === "out");
    const income = load().categories.find((c) => c.type === "in")!;
    expect(() => ops.renameCategory(db, a.id, " ")).toThrow("até 40");
    expect(() => ops.renameCategory(db, a.id, "x".repeat(41))).toThrow("até 40");
    expect(() => ops.renameCategory(db, a.id, b.name.toUpperCase())).toThrow("Já existe");
    expect(() => ops.renameCategory(db, 9999, "Nova")).toThrow("não encontrada");
    ops.renameCategory(db, income.id, a.name);
    expect(load().categories.find((c) => c.id === income.id)!.name).toBe(a.name);
    expect(load().categories.find((c) => c.id === a.id)!.name).toBe(a.name);
  });
  it("guarda o percentual no banco", () => {
    ops.setLimitPct(db, 55);
    expect(load().limitPct).toBe(55);
    expect(() => ops.setLimitPct(db, 0)).toThrow();
  });
  it("valida lançamentos", () => {
    const ok = { type: "out" as const, name: "Luz", cents: 100, month: "2026-12", categoryId: outCategory(), userId: me };
    ops.addEntry(db, ok);
    expect(() => ops.addEntry(db, { ...ok, cents: -1 })).toThrow();
    expect(() => ops.addEntry(db, { ...ok, type: "in" })).toThrow("categoria");
    expect(load().entries).toHaveLength(1);
    expect(() => ops.deleteCategory(db, ok.categoryId)).toThrow("lançamentos");
  });
  it("repete um lançamento pelos meses escolhidos, virando o ano", () => {
    ops.addEntry(db, { type: "out", name: "Aluguel", cents: 150050, month: "2026-11", categoryId: outCategory(), userId: me, repeat: 4 });
    expect(load().entries.map((e) => [e.name, e.cents, e.month])).toEqual(
      ["2026-11", "2026-12", "2027-01", "2027-02"].map((m) => ["Aluguel", 150050, monthIndex(m)]),
    );
  });
  it("repete entradas também, até 60 meses", () => {
    const categoryId = load().categories.find((c) => c.type === "in")!.id;
    ops.addEntry(db, { type: "in", name: "Salário", cents: 100, month: "2026-12", categoryId, userId: me, repeat: 60 });
    const list = load().entries;
    expect(list).toHaveLength(60);
    expect(list.at(-1)!.month).toBe(monthIndex("2031-11"));
  });
  it.each([0, -1, 1.5, 61, NaN, "3" as unknown as number])("recusa repetir por %s meses sem gravar nada", (repeat) => {
    expect(() => ops.addEntry(db, { type: "out", name: "Luz", cents: 100, month: "2026-12", categoryId: outCategory(), userId: me, repeat })).toThrow("1 a 60");
    expect(load().entries).toEqual([]);
  });
  it("não deixa o guardado de uma meta ficar negativo", () => {
    const goalId = ops.addGoal(db, { name: "Viagem", target: 1000, due: null }, "2026-12");
    ops.addMove(db, { goalId, month: "2026-12", cents: 500, withdraw: false, userId: me }, "2026-12");
    expect(() => ops.addMove(db, { goalId, month: "2026-12", cents: 600, withdraw: true, userId: me }, "2026-12")).toThrow();
    ops.addMove(db, { goalId, month: "2026-12", cents: 400, withdraw: true, userId: me }, "2026-12");
    expect(() => ops.deleteMove(db, load().moves[0].id)).toThrow("negativo");
  });
  it("excluir o cartão apaga as compras", () => {
    ops.saveCard(db, { name: "Nu", closeDay: 28, dueDay: 5 });
    expect(() => ops.saveCard(db, { name: "nu", closeDay: 1, dueDay: 2 })).toThrow("Já existe");
    const cardId = load().cards[0].id;
    expect(ops.addPurchase(db, { cardId, name: "TV", cents: 900, installments: 3, date: "2026-12-10", categoryId: outCategory(), userId: me })).toBe("2027-01");
    ops.deleteCard(db, cardId);
    expect(load().purchases).toEqual([]);
  });
  it.each([[28, 5], [10, 17], [1, 10], [31, 31]])("cartão novo com valor já na fatura (fecha %i, vence %i)", (closeDay, dueDay) => {
    ops.saveCard(db, { name: "Nu", closeDay, dueDay, initial: { cents: 5000, month: "2026-12", userId: me } });
    const data = load();
    expect(parcels(data.cards, data.purchases).map((x) => [x.cents, x.month])).toEqual([[5000, monthIndex("2026-12")]]);
  });
  it("meta com valor prévio permite retirar até o que há", () => {
    const goalId = ops.addGoal(db, { name: "Casa", target: 1000, initial: 300, due: null }, "2026-12");
    ops.addMove(db, { goalId, month: "2026-12", cents: 200, withdraw: true, userId: me }, "2026-12");
    expect(() => ops.clearGoalInitial(db, goalId)).toThrow("negativo");
  });
  it("importa, cria categoria e desfaz", () => {
    const report = ops.importExpenses(db, JSON.stringify([{ nome: "Ração", valor: 95, mes: "2026-12", categoria: "Pets" }, { nome: "x" }]), me);
    expect(report).toMatchObject({ count: 1, createdCategories: ["Pets"], month: "2026-12" });
    expect(report.errors).toHaveLength(1);
    ops.undoImport(db, report.importId!);
    expect(load().entries).toEqual([]);
    expect(load().categories.some((c) => c.name === "Pets")).toBe(false);
    expect(() => ops.undoImport(db, report.importId!)).toThrow();
  });
});
