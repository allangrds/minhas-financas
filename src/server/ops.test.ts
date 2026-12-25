import { beforeEach, describe, expect, it } from "vitest";
import { openDb, type Db } from "../db";
import { users } from "../db/schema";
import * as ops from "./ops";
import { must } from "../domain/must";
import { parcels } from "../domain/cards";
import { occurrences } from "../domain/recurring";
import { monthIndex } from "../domain/format";
import { limitFor } from "../domain/limits";

let db: Db;
let me: number;
const load = () => ops.loadData(db, me, "2026-12-22");
const outCategory = () => must(load().categories.find((c) => c.type === "out")).id;

beforeEach(() => {
  db = openDb(":memory:");
  me = db.insert(users).values({ username: "a", name: "Allan", passwordHash: "x" }).returning().get().id;
});

describe("operações", () => {
  it("terminar o tour marca só a pessoa, pode repetir e recusa quem não existe", () => {
    db.insert(users).values({ username: "b", name: "Bia", passwordHash: "x" }).run();
    const seen = () => db.select().from(users).orderBy(users.id).all().map((u) => u.toured);
    expect(seen()).toEqual([false, false]);
    ops.finishTour(db, me);
    ops.finishTour(db, me);
    expect(seen()).toEqual([true, false]);
    expect(() => ops.finishTour(db, 999)).toThrow("Pessoa não encontrada");
  });
  it("concluir o guia marca só a pessoa, pode repetir e recusa quem não existe", () => {
    const other = db.insert(users).values({ username: "b", name: "Bia", passwordHash: "x" }).returning().get().id;
    const done = () => db.select().from(users).orderBy(users.id).all().map((u) => u.onboarded);
    expect(done()).toEqual([false, false]);
    ops.finishOnboarding(db, me);
    ops.finishOnboarding(db, me);
    expect(done()).toEqual([true, false]);
    expect(() => ops.finishOnboarding(db, other + 100)).toThrow("Pessoa não encontrada");
  });
  it("começa vazio, com categorias e limite", () => {
    expect(load()).toMatchObject({ entries: [], cards: [], goals: [], limitPct: 70, limitChanges: [] });
    expect(load().categories).toHaveLength(8);
  });
  it("marca e desmarca uma categoria de saída como essencial", () => {
    const id = outCategory();
    expect(load().categories.map((c) => c.essential)).toEqual(Array(8).fill(false));
    ops.setCategoryEssential(db, id, true);
    expect(must(load().categories.find((c) => c.id === id)).essential).toBe(true);
    ops.setCategoryEssential(db, id, false);
    expect(must(load().categories.find((c) => c.id === id)).essential).toBe(false);
    const inCategory = must(load().categories.find((c) => c.type === "in")).id;
    expect(() => ops.setCategoryEssential(db, inCategory, true)).toThrow("saída");
    expect(() => ops.setCategoryEssential(db, 9999, true)).toThrow("saída");
  });
  it("categoria criada depois começa como não essencial", () => {
    const id = ops.addCategory(db, "out", "Farmácia");
    expect(must(load().categories.find((c) => c.id === id)).essential).toBe(false);
  });
  it("renomeia uma categoria e mantém os lançamentos nela", () => {
    const id = outCategory();
    ops.addEntry(db, { type: "out", name: "Luz", cents: 100, month: "2026-12", categoryId: id, userId: me });
    ops.renameCategory(db, id, "  Casa e contas ");
    expect(must(load().categories.find((c) => c.id === id)).name).toBe("Casa e contas");
    expect(load().entries[0].categoryId).toBe(id);
    ops.renameCategory(db, id, "casa e contas");
    expect(must(load().categories.find((c) => c.id === id)).name).toBe("casa e contas");
  });
  it("não renomeia para vazio, longo, repetido no mesmo tipo ou categoria que não existe", () => {
    const [a, b] = load().categories.filter((c) => c.type === "out");
    const income = must(load().categories.find((c) => c.type === "in"));
    expect(() => ops.renameCategory(db, a.id, " ")).toThrow("até 40");
    expect(() => ops.renameCategory(db, a.id, "x".repeat(41))).toThrow("até 40");
    expect(() => ops.renameCategory(db, a.id, b.name.toUpperCase())).toThrow("Já existe");
    expect(() => ops.renameCategory(db, 9999, "Nova")).toThrow("não encontrada");
    ops.renameCategory(db, income.id, a.name);
    expect(must(load().categories.find((c) => c.id === income.id)).name).toBe(a.name);
    expect(must(load().categories.find((c) => c.id === a.id)).name).toBe(a.name);
  });
  const pctOf = (month: string) => limitFor(load().limitPct, load().limitChanges, monthIndex(month));
  const setPct = (pct: number, month: string, now = "2026-12") => ops.setLimitPct(db, pct, month, now);
  it("limite do mês atual vale dali para a frente e não muda o passado", () => {
    setPct(55, "2026-12");
    expect(["2026-11", "2026-12", "2027-01", "2028-05"].map(pctOf)).toEqual([70, 55, 55, 55]);
  });
  it("limite de um mês passado vale só para ele", () => {
    setPct(40, "2026-09");
    expect(["2026-08", "2026-09", "2026-10", "2026-12", "2027-01"].map(pctOf)).toEqual([70, 40, 70, 70, 70]);
  });
  it("mês passado depois de uma mudança anterior: o seguinte mantém o valor que tinha", () => {
    setPct(55, "2026-06", "2026-06"); // feita em junho, quando junho era o mês atual
    setPct(40, "2026-09");
    expect(["2026-05", "2026-06", "2026-08", "2026-09", "2026-10", "2026-12"].map(pctOf)).toEqual([70, 55, 55, 40, 55, 55]);
  });
  it("mês passado cujo seguinte já tem mudança própria não cria outra", () => {
    setPct(55, "2026-10", "2026-10");
    setPct(40, "2026-09");
    expect(["2026-09", "2026-10", "2026-11"].map(pctOf)).toEqual([40, 55, 55]);
    expect(load().limitChanges).toHaveLength(2);
  });
  it("mês futuro vale dali em diante e deixa o atual como estava", () => {
    setPct(30, "2027-03");
    expect(["2026-12", "2027-02", "2027-03", "2028-01"].map(pctOf)).toEqual([70, 70, 30, 30]);
  });
  it("mudar o mesmo mês de novo sobrescreve; virada de ano no mês passado", () => {
    setPct(55, "2026-12");
    setPct(60, "2026-12");
    expect(pctOf("2027-01")).toBe(60);
    setPct(20, "2025-12");
    expect(["2025-12", "2026-01", "2026-11"].map(pctOf)).toEqual([20, 70, 70]);
    expect(load().limitChanges.filter((c) => c.month === monthIndex("2026-12"))).toHaveLength(1);
  });
  it("recusa percentual e mês inválidos", () => {
    for (const bad of [0, 201, -5, 55.5, NaN, "55" as unknown as number]) expect(() => setPct(bad, "2026-12")).toThrow();
    for (const bad of ["", "2026-13", "dez/26"]) expect(() => setPct(55, bad)).toThrow("mês");
    expect(load().limitChanges).toEqual([]);
  });
  it("valida lançamentos", () => {
    const ok = { type: "out" as const, name: "Luz", cents: 100, month: "2026-12", categoryId: outCategory(), userId: me };
    ops.addEntry(db, ok);
    expect(() => ops.addEntry(db, { ...ok, cents: -1 })).toThrow();
    expect(() => ops.addEntry(db, { ...ok, type: "in" })).toThrow("categoria");
    expect(load().entries).toHaveLength(1);
    expect(() => ops.deleteCategory(db, ok.categoryId)).toThrow("lançamentos");
  });
  it("repetir cria uma conta recorrente com fim, virando o ano", () => {
    ops.addEntry(db, { type: "out", name: "Aluguel", cents: 150050, month: "2026-11", categoryId: outCategory(), userId: me, repeat: 4 });
    expect(load().entries).toEqual([]);
    expect(load().recurring).toMatchObject([{ type: "out", userId: me, start: monthIndex("2026-11"), end: monthIndex("2027-02"), exceptions: [] }]);
    expect(load().recurring[0].changes).toEqual([{ month: monthIndex("2026-11"), name: "Aluguel", cents: 150050, categoryId: outCategory() }]);
  });
  it("repete entradas por até 60 meses, ou sem fim; um mês só é um lançamento solto", () => {
    const categoryId = must(load().categories.find((c) => c.type === "in")).id;
    const salary = { type: "in" as const, name: "Salário", cents: 100, month: "2026-12", categoryId, userId: me };
    ops.addEntry(db, { ...salary, repeat: 60 });
    ops.addEntry(db, { ...salary, repeat: null });
    ops.addEntry(db, { ...salary, repeat: 1 });
    expect(load().recurring.map((r) => r.end)).toEqual([monthIndex("2031-11"), null]);
    expect(load().entries).toHaveLength(1);
  });
  it.each([0, -1, 1.5, 61, NaN, "3" as unknown as number])("recusa repetir por %s meses sem gravar nada", (repeat) => {
    expect(() => ops.addEntry(db, { type: "out", name: "Luz", cents: 100, month: "2026-12", categoryId: outCategory(), userId: me, repeat })).toThrow("1 a 60");
    expect([load().entries, load().recurring]).toEqual([[], []]);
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
    expect(ops.addPurchase(db, { cardId, name: "TV", cents: 900, installments: 3, date: "2026-12-10", categoryId: outCategory(), userId: me })).toBe("2026-12");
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
    ops.undoImport(db, must(report.importId));
    expect(load().entries).toEqual([]);
    expect(load().categories.some((c) => c.name === "Pets")).toBe(false);
    expect(() => ops.undoImport(db, must(report.importId))).toThrow();
  });
});

describe("saída lançada", () => {
  it("não tem marca de efetivada: toda saída conta igual", () => {
    ops.addEntry(db, { type: "out", name: "Aluguel", cents: 220000, month: "2026-12", categoryId: outCategory(), userId: me });
    expect(load().entries[0]).not.toHaveProperty("effective");
  });
});

describe("editar", () => {
  const inCategory = () => must(load().categories.find((c) => c.type === "in")).id;
  it("edita um lançamento sem trocar tipo nem responsável", () => {
    const other = db.insert(users).values({ username: "k", name: "Kamila", passwordHash: "x" }).returning().get().id;
    ops.addEntry(db, { type: "out", name: "Luz", cents: 100, month: "2026-12", categoryId: outCategory(), userId: other });
    const [cat2] = load().categories.filter((c) => c.type === "out").slice(1);
    const id = load().entries[0].id;
    ops.updateEntry(db, id, { name: " Luz de janeiro ", cents: 21240, month: "2027-01", categoryId: cat2.id });
    expect(load().entries[0]).toMatchObject({ id, type: "out", name: "Luz de janeiro", cents: 21240, month: monthIndex("2027-01"), categoryId: cat2.id, userId: other });
  });
  it("valida a edição como o lançamento novo, sem mudar nada se falhar", () => {
    ops.addEntry(db, { type: "out", name: "Luz", cents: 100, month: "2026-12", categoryId: outCategory(), userId: me });
    const before = load().entries[0];
    const ok = { name: "Luz", cents: 100, month: "2026-12", categoryId: outCategory() };
    expect(() => ops.updateEntry(db, before.id, { ...ok, cents: 0 })).toThrow("maior que zero");
    expect(() => ops.updateEntry(db, before.id, { ...ok, cents: -5 })).toThrow("maior que zero");
    expect(() => ops.updateEntry(db, before.id, { ...ok, name: " " })).toThrow("nome");
    expect(() => ops.updateEntry(db, before.id, { ...ok, month: "2026-13" })).toThrow("mês");
    expect(() => ops.updateEntry(db, before.id, { ...ok, categoryId: inCategory() })).toThrow("categoria");
    expect(() => ops.updateEntry(db, 9999, ok)).toThrow("não encontrado");
    expect(load().entries[0]).toEqual(before);
  });
  it("edita uma compra e as parcelas se refazem; a soma das parcelas é o total", () => {
    ops.saveCard(db, { name: "Nu", closeDay: 28, dueDay: 5 });
    const cardId = load().cards[0].id;
    ops.addPurchase(db, { cardId, name: "TV", cents: 900, installments: 3, date: "2026-12-10", categoryId: outCategory(), userId: me });
    const id = load().purchases[0].id;
    expect(ops.updatePurchase(db, id, { name: "TV 50", cents: 1000, installments: 3, date: "2026-12-29", categoryId: outCategory() })).toBe("2027-01");
    const data = load();
    expect(data.purchases[0]).toMatchObject({ name: "TV 50", cents: 1000, installments: 3, date: "2026-12-29", userId: me });
    const list = parcels(data.cards, data.purchases);
    expect(list.map((x) => x.cents).reduce((a, b) => a + b)).toBe(1000);
    expect(list.map((x) => x.month)).toEqual(["2027-01", "2027-02", "2027-03"].map(monthIndex));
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

describe("entrada adulterada (a tela não é confiável)", () => {
  it("recusa tipo que não é entrada nem saída", () => {
    const type = "outro" as "in";
    expect(() => ops.addCategory(db, type, "X")).toThrow("Tipo inválido.");
    expect(() => ops.addEntry(db, { type, name: "X", cents: 1, month: "2026-12", categoryId: outCategory(), userId: me })).toThrow("Tipo inválido.");
  });
  it("só marca como essencial com o booleano verdadeiro", () => {
    const id = outCategory();
    ops.setCategoryEssential(db, id, "false");
    expect(load().categories.find((c) => c.id === id)).toMatchObject({ essential: false });
  });
});

describe("conta recorrente", () => {
  const m = monthIndex;
  const rent = (cents: number) => ({ name: "Aluguel", cents, categoryId: outCategory() });
  const add = (repeat: number | null = null, month = "2026-10") => {
    ops.addEntry(db, { type: "out", ...rent(1000), month, userId: me, repeat });
    return must(load().recurring.at(-1)).id;
  };
  const cents = (months: string[]) => {
    const list = occurrences(load().recurring, m("2030-12"));
    return months.map((x) => list.find((i) => i.month === m(x))?.cents ?? null);
  };
  const YEAR = ["2026-10", "2026-11", "2026-12", "2027-01", "2027-02"];

  it("reajuste em diante não muda o passado e substitui o que vinha depois, menos os excluídos", () => {
    const id = add();
    ops.updateOccurrence(db, { id: id, month: "2027-02" }, rent(3000), "forward");
    ops.updateOccurrence(db, { id: id, month: "2027-01" }, rent(1700), "one");
    ops.deleteOccurrence(db, { id: id, month: "2026-12" }, "one");
    ops.updateOccurrence(db, { id: id, month: "2026-11" }, rent(2000), "forward");
    expect(cents(YEAR)).toEqual([1000, 2000, null, 2000, 2000]);
  });
  it("reajustar de novo o mesmo mês sobrescreve", () => {
    const id = add();
    ops.updateOccurrence(db, { id: id, month: "2026-11" }, rent(2000), "forward");
    ops.updateOccurrence(db, { id: id, month: "2026-11" }, rent(2500), "forward");
    expect(cents(YEAR)).toEqual([1000, 2500, 2500, 2500, 2500]);
    expect(load().recurring[0].changes).toHaveLength(2);
  });
  it("ajuste de um mês só não vaza, e vale também dentro de um trecho reajustado", () => {
    const id = add();
    ops.updateOccurrence(db, { id: id, month: "2026-11" }, rent(2000), "forward");
    ops.updateOccurrence(db, { id: id, month: "2026-12" }, rent(999), "one");
    ops.updateOccurrence(db, { id: id, month: "2026-12" }, rent(888), "one");
    expect(cents(YEAR)).toEqual([1000, 2000, 888, 2000, 2000]);
  });
  it("excluir só um mês mantém os outros", () => {
    const id = add();
    ops.deleteOccurrence(db, { id: id, month: "2026-10" }, "one");
    ops.deleteOccurrence(db, { id: id, month: "2026-12" }, "one");
    expect(cents(YEAR)).toEqual([null, 1000, null, 1000, 1000]);
  });
  it("excluir em diante encerra no mês anterior; no primeiro mês, apaga a conta", () => {
    const id = add();
    ops.updateOccurrence(db, { id: id, month: "2027-02" }, rent(3000), "forward");
    ops.deleteOccurrence(db, { id: id, month: "2027-01" }, "forward");
    expect(load().recurring[0]).toMatchObject({ end: m("2026-12") });
    expect(load().recurring[0].changes).toHaveLength(1);
    expect(cents(YEAR)).toEqual([1000, 1000, 1000, null, null]);
    ops.deleteOccurrence(db, { id: id, month: "2026-10" }, "forward");
    expect(load().recurring).toEqual([]);
  });
  it("conta com fim e sem nenhum mês restante é apagada", () => {
    const id = add(2);
    ops.deleteOccurrence(db, { id: id, month: "2026-10" }, "one");
    ops.deleteOccurrence(db, { id: id, month: "2026-11" }, "one");
    expect(load().recurring).toEqual([]);
  });
  it("recusa mês fora da conta ou excluído, conta inexistente, alcance e valores inválidos, sem gravar", () => {
    const id = add(3);
    ops.deleteOccurrence(db, { id: id, month: "2026-11" }, "one");
    const before = load().recurring;
    for (const bad of ["2026-09", "2027-01", "2026-11"]) {
      expect(() => ops.updateOccurrence(db, { id: id, month: bad }, rent(2), "one")).toThrow("não encontrado");
      expect(() => ops.deleteOccurrence(db, { id: id, month: bad }, "forward")).toThrow("não encontrado");
    }
    expect(() => ops.updateOccurrence(db, { id: id + 1, month: "2026-10" }, rent(2), "one")).toThrow("não encontrado");
    expect(() => ops.updateOccurrence(db, { id: id, month: "" }, rent(2), "one")).toThrow("mês");
    expect(() => ops.updateOccurrence(db, { id: id, month: "2026-10" }, rent(2), "tudo" as "one")).toThrow("vale");
    expect(() => ops.deleteOccurrence(db, { id: id, month: "2026-10" }, "tudo" as "one")).toThrow("vale");
    for (const value of [0, -1, 1.5, 100_000_000_001]) expect(() => ops.updateOccurrence(db, { id: id, month: "2026-10" }, rent(value), "forward")).toThrow("maior que zero");
    const income = must(load().categories.find((c) => c.type === "in")).id;
    expect(() => ops.updateOccurrence(db, { id: id, month: "2026-10" }, { ...rent(2), categoryId: income }, "one")).toThrow("categoria");
    expect(load().recurring).toEqual(before);
  });
  it("um lançamento solto vira recorrente, mantendo tipo e responsável", () => {
    const other = db.insert(users).values({ username: "b", name: "Bia", passwordHash: "x" }).returning().get().id;
    ops.addEntry(db, { type: "out", ...rent(1000), month: "2026-10", userId: other });
    const entry = load().entries[0].id;
    ops.makeRecurring(db, entry, { ...rent(1200), month: "2026-12", repeat: null });
    expect(load().entries).toEqual([]);
    expect(load().recurring).toMatchObject([{ type: "out", userId: other, start: m("2026-12"), end: null }]);
    expect(cents(["2026-12"])).toEqual([1200]);
  });
  it("não converte sem repetição, com número inválido ou lançamento inexistente", () => {
    ops.addEntry(db, { type: "out", ...rent(1000), month: "2026-10", userId: me });
    const entry = load().entries[0].id;
    for (const repeat of [1, 0, 61]) expect(() => ops.makeRecurring(db, entry, { ...rent(5), month: "2026-10", repeat })).toThrow("2 a 60");
    expect(() => ops.makeRecurring(db, entry + 1, { ...rent(5), month: "2026-10", repeat: null })).toThrow("não encontrado");
    expect([load().entries.length, load().recurring.length]).toEqual([1, 0]);
  });
  it("categoria usada só por uma conta recorrente, até em um mês ou reajuste, não pode ser excluída", () => {
    const id = add();
    const free = () => ops.addCategory(db, "out", `c${load().categories.length}`);
    const [only, later] = [free(), free()];
    ops.updateOccurrence(db, { id: id, month: "2026-11" }, { ...rent(1), categoryId: only }, "one");
    ops.updateOccurrence(db, { id: id, month: "2027-01" }, { ...rent(1), categoryId: later }, "forward");
    for (const used of [outCategory(), only, later]) expect(() => ops.deleteCategory(db, used)).toThrow("lançamentos");
    ops.deleteOccurrence(db, { id: id, month: "2026-10" }, "forward");
    ops.deleteCategory(db, later);
    expect(load().categories.some((c) => c.id === later)).toBe(false);
  });
});
