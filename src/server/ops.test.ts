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

describe("saída efetivada", () => {
  const out = () => ({ type: "out" as const, name: "Aluguel", cents: 220000, month: "2026-12", categoryId: outCategory(), userId: me });
  it("nasce planejada, a menos que venha marcada", () => {
    ops.addEntry(db, out());
    ops.addEntry(db, { ...out(), effective: true });
    expect(load().entries.map((e) => e.effective)).toEqual([false, true]);
  });
  it("ao repetir, só o primeiro mês leva a marca", () => {
    ops.addEntry(db, { ...out(), month: "2026-12", repeat: 3, effective: true });
    expect(load().entries.map((e) => [e.month, e.effective])).toEqual([[monthIndex("2026-12"), true], [monthIndex("2027-01"), false], [monthIndex("2027-02"), false]]);
  });
  it("entrada nunca fica marcada", () => {
    const categoryId = load().categories.find((c) => c.type === "in")!.id;
    ops.addEntry(db, { type: "in", name: "Salário", cents: 100, month: "2026-12", categoryId, userId: me, effective: true });
    expect(load().entries[0].effective).toBe(false);
  });
  it("marca e desmarca uma saída", () => {
    ops.addEntry(db, out());
    const id = load().entries[0].id;
    ops.setEntryEffective(db, id, true);
    expect(load().entries[0].effective).toBe(true);
    ops.setEntryEffective(db, id, false);
    expect(load().entries[0].effective).toBe(false);
  });
  it("não marca entrada nem lançamento que não existe (ou já foi excluído)", () => {
    const categoryId = load().categories.find((c) => c.type === "in")!.id;
    ops.addEntry(db, { type: "in", name: "Salário", cents: 100, month: "2026-12", categoryId, userId: me });
    expect(() => ops.setEntryEffective(db, load().entries[0].id, true)).toThrow("Só saídas");
    ops.addEntry(db, out());
    const id = load().entries[1].id;
    ops.deleteEntry(db, id);
    expect(() => ops.setEntryEffective(db, id, true)).toThrow("não encontrado");
  });
  it("importação grava as saídas já efetivadas", () => {
    ops.importExpenses(db, JSON.stringify([{ nome: "Ração", valor: 95, mes: "2026-12", categoria: "Pets" }]), me);
    expect(load().entries[0].effective).toBe(true);
  });
});

describe("editar", () => {
  const inCategory = () => load().categories.find((c) => c.type === "in")!.id;
  it("edita um lançamento sem trocar tipo nem responsável", () => {
    const other = db.insert(users).values({ username: "k", name: "Kamila", passwordHash: "x" }).returning().get().id;
    ops.addEntry(db, { type: "out", name: "Luz", cents: 100, month: "2026-12", categoryId: outCategory(), userId: other });
    const [cat2] = load().categories.filter((c) => c.type === "out").slice(1);
    const id = load().entries[0].id;
    ops.updateEntry(db, id, { name: " Luz de janeiro ", cents: 21240, month: "2027-01", categoryId: cat2.id, effective: true });
    expect(load().entries[0]).toMatchObject({ id, type: "out", name: "Luz de janeiro", cents: 21240, month: monthIndex("2027-01"), categoryId: cat2.id, effective: true, userId: other });
  });
  it("valida a edição como o lançamento novo, sem mudar nada se falhar", () => {
    ops.addEntry(db, { type: "out", name: "Luz", cents: 100, month: "2026-12", categoryId: outCategory(), userId: me });
    const before = load().entries[0];
    const ok = { name: "Luz", cents: 100, month: "2026-12", categoryId: outCategory(), effective: false };
    expect(() => ops.updateEntry(db, before.id, { ...ok, cents: 0 })).toThrow("maior que zero");
    expect(() => ops.updateEntry(db, before.id, { ...ok, cents: -5 })).toThrow("maior que zero");
    expect(() => ops.updateEntry(db, before.id, { ...ok, name: " " })).toThrow("nome");
    expect(() => ops.updateEntry(db, before.id, { ...ok, month: "2026-13" })).toThrow("mês");
    expect(() => ops.updateEntry(db, before.id, { ...ok, categoryId: inCategory() })).toThrow("categoria");
    expect(() => ops.updateEntry(db, 9999, ok)).toThrow("não encontrado");
    expect(load().entries[0]).toEqual(before);
  });
  it("entrada editada continua sem a marca de efetivada", () => {
    ops.addEntry(db, { type: "in", name: "Salário", cents: 100, month: "2026-12", categoryId: inCategory(), userId: me });
    ops.updateEntry(db, load().entries[0].id, { name: "Salário", cents: 200, month: "2026-12", categoryId: inCategory(), effective: true });
    expect(load().entries[0]).toMatchObject({ cents: 200, effective: false });
  });
  it("edita uma compra e as parcelas se refazem; a soma das parcelas é o total", () => {
    ops.saveCard(db, { name: "Nu", closeDay: 28, dueDay: 5 });
    const cardId = load().cards[0].id;
    ops.addPurchase(db, { cardId, name: "TV", cents: 900, installments: 3, date: "2026-12-10", categoryId: outCategory(), userId: me });
    const id = load().purchases[0].id;
    expect(ops.updatePurchase(db, id, { name: "TV 50", cents: 1000, installments: 3, date: "2026-12-29", categoryId: outCategory() })).toBe("2027-02");
    const data = load();
    expect(data.purchases[0]).toMatchObject({ name: "TV 50", cents: 1000, installments: 3, date: "2026-12-29", userId: me });
    const list = parcels(data.cards, data.purchases);
    expect(list.map((x) => x.cents).reduce((a, b) => a + b)).toBe(1000);
    expect(list.map((x) => x.month)).toEqual(["2027-02", "2027-03", "2027-04"].map(monthIndex));
  });
  it("valida a compra editada", () => {
    ops.saveCard(db, { name: "Nu", closeDay: 28, dueDay: 5 });
    ops.addPurchase(db, { cardId: load().cards[0].id, name: "TV", cents: 900, installments: 3, date: "2026-12-10", categoryId: outCategory(), userId: me });
    const id = load().purchases[0].id;
    const ok = { name: "TV", cents: 900, installments: 3, date: "2028-02-29", categoryId: outCategory() };
    ops.updatePurchase(db, id, ok);
    expect(() => ops.updatePurchase(db, id, { ...ok, date: "2027-02-29" })).toThrow("data");
    expect(() => ops.updatePurchase(db, id, { ...ok, installments: 49 })).toThrow("1 a 48");
    expect(() => ops.updatePurchase(db, id, { ...ok, cents: 0 })).toThrow("maior que zero");
    expect(() => ops.updatePurchase(db, id, { ...ok, categoryId: inCategory() })).toThrow("categoria");
    expect(() => ops.updatePurchase(db, 9999, ok)).toThrow("não encontrada");
  });
  it("edita a meta: nome, objetivo, valor inicial e data", () => {
    const goalId = ops.addGoal(db, { name: "Viagem", target: 1000, due: null }, "2026-12");
    ops.updateGoal(db, goalId, { name: "Viagem ao Chile", target: 5000, initial: 300, due: "2027-06" }, "2026-12");
    expect(load().goals[0]).toMatchObject({ name: "Viagem ao Chile", target: 5000, initial: 300, due: monthIndex("2027-06") });
    ops.updateGoal(db, goalId, { name: "Viagem ao Chile", target: 5000, initial: 0, due: null }, "2026-12");
    expect(load().goals[0]).toMatchObject({ initial: 0, due: null });
  });
  it("data da meta: a partir deste mês, mas a data que já estava pode ficar", () => {
    const goalId = ops.addGoal(db, { name: "Viagem", target: 1000, due: "2026-12" }, "2026-12");
    // o tempo passou: a data antiga ficou para trás
    ops.updateGoal(db, goalId, { name: "Viagem", target: 2000, initial: 0, due: "2026-12" }, "2027-03");
    expect(load().goals[0]).toMatchObject({ target: 2000, due: monthIndex("2026-12") });
    expect(() => ops.updateGoal(db, goalId, { name: "Viagem", target: 2000, initial: 0, due: "2027-02" }, "2027-03")).toThrow("a partir deste mês");
    expect(() => ops.updateGoal(db, goalId, { name: " ", target: 2000, initial: 0, due: null }, "2027-03")).toThrow("nome");
    expect(() => ops.updateGoal(db, goalId, { name: "Viagem", target: 0, initial: 0, due: null }, "2027-03")).toThrow("maior que zero");
    expect(() => ops.updateGoal(db, 9999, { name: "Viagem", target: 10, initial: 0, due: null }, "2027-03")).toThrow("não encontrada");
  });
  it("o valor inicial não pode deixar o guardado negativo", () => {
    const goalId = ops.addGoal(db, { name: "Casa", target: 1000, initial: 300, due: null }, "2026-12");
    ops.addMove(db, { goalId, month: "2026-12", cents: 200, withdraw: true, userId: me }, "2026-12");
    expect(() => ops.updateGoal(db, goalId, { name: "Casa", target: 1000, initial: 100, due: null }, "2026-12")).toThrow("negativo");
    ops.updateGoal(db, goalId, { name: "Casa", target: 1000, initial: 200, due: null }, "2026-12");
    expect(load().goals[0].initial).toBe(200);
  });
  it("edita aporte e retirada, sem deixar o guardado negativo", () => {
    const other = db.insert(users).values({ username: "k", name: "Kamila", passwordHash: "x" }).returning().get().id;
    const goalId = ops.addGoal(db, { name: "Casa", target: 1000, due: null }, "2026-11");
    ops.addMove(db, { goalId, month: "2026-11", cents: 500, withdraw: false, userId: other }, "2026-12");
    ops.addMove(db, { goalId, month: "2026-12", cents: 300, withdraw: true, userId: me }, "2026-12");
    const [aporte, retirada] = load().moves;
    ops.updateMove(db, aporte.id, { cents: 600, month: "2026-10", withdraw: false }, "2026-12");
    expect(load().moves[0]).toMatchObject({ cents: 600, month: monthIndex("2026-10"), userId: other });
    expect(() => ops.updateMove(db, aporte.id, { cents: 200, month: "2026-10", withdraw: false }, "2026-12")).toThrow("negativo");
    expect(() => ops.updateMove(db, retirada.id, { cents: 601, month: "2026-12", withdraw: true }, "2026-12")).toThrow("maior que o valor guardado");
    ops.updateMove(db, retirada.id, { cents: 600, month: "2026-12", withdraw: true }, "2026-12");
    ops.updateMove(db, retirada.id, { cents: 50, month: "2026-12", withdraw: false }, "2026-12");
    expect(load().moves.map((m) => m.cents)).toEqual([600, 50]);
    expect(() => ops.updateMove(db, retirada.id, { cents: 50, month: "2027-01", withdraw: false }, "2026-12")).toThrow("até o mês atual");
    expect(() => ops.updateMove(db, retirada.id, { cents: 0, month: "2026-12", withdraw: false }, "2026-12")).toThrow("maior que zero");
    expect(() => ops.updateMove(db, 9999, { cents: 10, month: "2026-12", withdraw: false }, "2026-12")).toThrow("não encontrado");
  });
});
