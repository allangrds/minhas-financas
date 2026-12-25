import { describe, expect, it } from "vitest";
import { firstInvoice, parcels, split } from "./cards";
import { linePath, niceScale } from "./chart";
import { isDate, monthIndex, parseMoney, maskMoney } from "./format";
import { goalInfo, savedByMonth } from "./goals";
import { planImport } from "./import";
import { limitFor } from "./limits";
import { balanceCount, categoryRanking, categoryUsage, drawnRange, essentialBar, essentialSummary, filterByCategory, homeView, incomeOf, invoiceRows, monthSummary, monthTotals, splitByCard, topCardSpends, yearOverview, yearTotals } from "./stats";
import type { Item } from "./types";

const m = (s: string) => monthIndex(s);
const income = (month: string, cents: number): Item => ({ type: "in", name: "s", cents, month: m(month), categoryId: 1, userId: 1 });

describe("dinheiro e datas", () => {
  it("interpreta os formatos brasileiros", () => {
    expect(parseMoney("1.234,56")).toBe(123456);
    expect(parseMoney("1234.56")).toBe(123456);
    expect(parseMoney("1.500")).toBe(150000);
    expect(parseMoney("R$ 10")).toBe(1000);
    expect(parseMoney("0")).toBeNull();
    expect(parseMoney("-5")).toBeNull();
    expect(parseMoney("abc")).toBeNull();
  });
  it("recusa datas que não existem", () => {
    expect(isDate("2026-02-30")).toBe(false);
    expect(isDate("2028-02-29")).toBe(true);
  });
});

describe("cartão", () => {
  const card = { id: 1, name: "Nu", closeDay: 28, dueDay: 5 };
  // Regra revista: a fatura leva o nome do mês em que FECHA (antes, o mês em que era paga).
  it("compra antes do fechamento entra na fatura do próprio mês, mesmo vencendo no seguinte", () => {
    expect(firstInvoice({ closeDay: 25 }, "2026-12-22")).toBe(m("2026-12"));
    expect(firstInvoice(card, "2026-12-10")).toBe(m("2026-12"));
  });
  it("compra no dia do fechamento ou depois vai para a fatura seguinte, virando o ano", () => {
    expect(firstInvoice({ closeDay: 25 }, "2026-12-24")).toBe(m("2026-12"));
    expect(firstInvoice({ closeDay: 25 }, "2026-12-25")).toBe(m("2027-01"));
    expect(firstInvoice(card, "2026-12-28")).toBe(m("2027-01"));
  });
  it("fechamento no dia 1 ou 31", () => {
    expect(firstInvoice({ closeDay: 1 }, "2026-12-01")).toBe(m("2027-01"));
    expect(firstInvoice({ closeDay: 31 }, "2026-12-30")).toBe(m("2026-12"));
    expect(firstInvoice({ closeDay: 31 }, "2026-12-31")).toBe(m("2027-01"));
    expect(firstInvoice({ closeDay: 31 }, "2028-02-29")).toBe(m("2028-02"));
  });
  it("divide sem perder centavos", () => {
    expect(split(10000, 3)).toEqual([3334, 3333, 3333]);
  });
  it("gera uma parcela por mês", () => {
    const list = parcels([card], [{ id: 7, cardId: 1, name: "TV", cents: 30000, installments: 3, date: "2026-12-01", categoryId: 2, userId: 1 }]);
    expect(list.map((x) => x.month)).toEqual([m("2026-12"), m("2027-01"), m("2027-02")]);
  });
});

describe("metas", () => {
  const goal = { id: 1, name: "Reserva", target: 2_000_000, initial: 0, start: m("2026-07"), due: m("2027-12") };
  const moves = [100000, 120000, 80000, 100000, -40000, 150000].map((cents, i) => ({ id: i, goalId: 1, month: m("2026-07") + i, cents, userId: 1 }));
  it("prevê pela média dos últimos 3 meses", () => {
    const info = goalInfo(goal, moves, m("2026-12"));
    expect(info.avg).toBe(70000);
    expect(info.need).toBe(22);
    expect(info.arrival).toBe(m("2028-10"));
    expect(info.required).toBe(124167);
  });
  it("sem média positiva não há previsão", () => {
    expect(goalInfo(goal, [], m("2026-12")).need).toBeNull();
  });
  it("acumula o guardado", () => {
    expect(savedByMonth(goal, moves, [m("2026-07"), m("2026-08")])).toEqual([100000, 220000]);
  });
});

describe("visão geral", () => {
  it("não marca mês futuro como acima do limite", () => {
    const out: Item = { type: "out", name: "p", cents: 100, month: m("2027-01"), categoryId: 1, userId: 1 };
    expect(yearOverview({ items: [out], moves: [], year: 2027, pctOf: () => 50, now: m("2026-12") })[0].over).toBe(0);
  });
  it("estima a receita pela média quando o mês não tem entradas", () => {
    const items = [income("2026-11", 1000), income("2026-12", 3000)];
    expect(incomeOf(items, m("2027-01"), m("2026-12"))).toEqual({ cents: 2000, estimated: true });
    expect(invoiceRows({ items, invoiceItems: [], range: [m("2027-01")], pctOf: () => 50, now: m("2026-12") })[0].limit).toBe(1000);
  });
  it("desenha do primeiro dado até o mês atual", () => {
    expect(drawnRange([false, true, false, false], 2)).toEqual([1, 3]);
    expect(drawnRange([false, false], 1)).toEqual([0, 0]);
  });
});

describe("meses no positivo e no negativo", () => {
  const expense = (month: string, cents: number): Item => ({ ...income(month, cents), type: "out" });
  const count = (items: Item[], year = 2026) => balanceCount(yearOverview({ items, moves: [], year, pctOf: () => 70, now: m("2026-12") }), m("2026-12"));

  it("sem lançamentos não conta mês nenhum", () => {
    expect(count([])).toEqual({ positive: 0, negative: 0, avgShort: 0 });
  });
  it("conta sobra e empate como positivo, e falta como negativo, mesmo por um centavo", () => {
    expect(count([
      income("2026-01", 1000), expense("2026-01", 400),
      income("2026-02", 500), expense("2026-02", 500),
      income("2026-03", 500), expense("2026-03", 501),
      expense("2026-04", 100),
      income("2026-12", 100),
    ])).toEqual({ positive: 3, negative: 2, avgShort: 51 }); // faltou 1 e 100: média 50,5
  });
  it("a média é do que faltou só nos meses negativos", () => {
    expect(count([
      income("2026-01", 100000), expense("2026-01", 150000),
      income("2026-02", 100000), expense("2026-02", 130000),
      income("2026-03", 900000),
    ])).toEqual({ positive: 1, negative: 2, avgShort: 40000 });
  });
  it("ignora meses futuros, mesmo já com parcelas, e outros anos", () => {
    expect(count([expense("2027-01", 100), income("2025-12", 100)], 2027)).toEqual({ positive: 0, negative: 0, avgShort: 0 });
    expect(count([expense("2027-01", 100), income("2025-12", 100)])).toEqual({ positive: 0, negative: 0, avgShort: 0 });
  });
});

describe("ranking de categorias no ano", () => {
  const expense = (month: string, cents: number, categoryId: number): Item => ({ ...income(month, cents), type: "out", categoryId });
  const now = m("2026-12");

  it("sem saídas não há ranking", () => {
    expect(categoryRanking([income("2026-01", 100)], 2026, now)).toEqual({ income: 100, rows: [] });
  });
  it("soma o ano por categoria, da maior para a menor, sobre o total das entradas", () => {
    expect(categoryRanking([
      income("2026-01", 60000), income("2026-02", 40000),
      expense("2026-01", 10000, 1), expense("2026-02", 15000, 1),
      expense("2026-03", 120000, 2),
    ], 2026, now)).toEqual({ income: 100000, rows: [
      { categoryId: 2, cents: 120000, share: 1.2 },
      { categoryId: 1, cents: 25000, share: 0.25 },
    ] });
  });
  it("sem entradas não calcula percentual", () => {
    expect(categoryRanking([expense("2026-01", 500, 1)], 2026, now).rows).toEqual([{ categoryId: 1, cents: 500, share: null }]);
  });
  it("ignora meses futuros e outros anos, nas entradas e nas saídas", () => {
    const items = [income("2025-12", 100), expense("2025-12", 100, 1), income("2027-01", 100), expense("2027-01", 100, 1)];
    expect(categoryRanking(items, 2026, now)).toEqual({ income: 0, rows: [] });
    expect(categoryRanking(items, 2027, now)).toEqual({ income: 0, rows: [] });
  });
});

describe("filtro por categoria", () => {
  const item = (categoryId: number, cents: number): Item => ({ ...income("2026-12", cents), categoryId });
  const list = [item(2, 100), item(1, 50), item(2, 30)];

  it("sem escolha mostra tudo e oferece só as categorias que estão na lista", () => {
    expect(filterByCategory(list, null)).toEqual({ ids: [2, 1], active: null, list });
  });
  it("filtra pela categoria escolhida", () => {
    expect(filterByCategory(list, 2)).toEqual({ ids: [2, 1], active: 2, list: [list[0], list[2]] });
  });
  it("categoria sem itens no mês volta a mostrar tudo, em vez de uma lista vazia", () => {
    expect(filterByCategory(list, 9)).toEqual({ ids: [2, 1], active: null, list });
    expect(filterByCategory([], 2)).toEqual({ ids: [], active: null, list: [] });
  });
});

describe("maiores gastos no cartão", () => {
  const buy = (name: string, cents: number, month = "2026-12"): Item => ({ ...income(month, cents), type: "out", name, cardId: 1 });
  const top = (items: Item[]) => topCardSpends(items, m("2026-01"), m("2026-12"));

  it("sem compras, lista vazia", () => {
    expect(top([])).toEqual([]);
  });
  it("junta o mesmo nome, ignorando maiúsculas, e ordena do maior para o menor", () => {
    expect(top([buy("Rodosnack Petropen Lan", 9016), buy("Uber *Trip", 2000), buy("UBER *TRIP", 8000, "2026-03")])).toEqual([
      { name: "Uber *Trip", cents: 10000, count: 2 },
      { name: "Rodosnack Petropen Lan", cents: 9016, count: 1 },
    ]);
  });
  it("junta as parcelas da mesma loja, já cobradas ou futuras", () => {
    expect(top([buy("Tokstok - Parcela 1/3", 100, "2026-10"), buy("Tokstok - Parcela 2/3", 100, "2026-11"), buy("Tokstok - Parcelas 3 a 3 de 3", 100)]))
      .toEqual([{ name: "Tokstok", cents: 300, count: 3 }]);
  });
  it("só conta cartão, saídas e os meses pedidos", () => {
    expect(top([{ ...buy("Aluguel", 100), cardId: undefined }, { ...buy("Salário", 100), type: "in" }, buy("antes", 100, "2025-12"), buy("depois", 100, "2027-01")])).toEqual([]);
  });
  it("para em 15", () => {
    const list = top(Array.from({ length: 20 }, (_, i) => buy(`Loja ${i}`, i + 1)));
    expect(list).toHaveLength(15);
    expect([list[0].name, list[14].name]).toEqual(["Loja 19", "Loja 5"]);
  });
});

describe("resumo do mês", () => {
  const out = (cents: number, cardId?: number): Item => ({ ...income("2026-12", cents), type: "out", cardId });
  it("sem lançamentos, tudo zero", () => {
    expect(monthSummary([], m("2026-12"), 70)).toEqual({ inc: 0, out: 0, left: 0, cap: 0, over: 0, card: 0 });
  });
  it("calcula sobra, limite, excesso e quanto foi no cartão", () => {
    expect(monthSummary([income("2026-12", 100000), out(50000), out(30000, 1), out(5000, 2), income("2026-11", 999)], m("2026-12"), 70))
      .toEqual({ inc: 100000, out: 85000, left: 15000, cap: 70000, over: 15000, card: 35000 });
  });
  it("mês no vermelho tem sobra negativa; limite arredonda centavos", () => {
    expect(monthSummary([income("2026-12", 333), out(500)], m("2026-12"), 70)).toMatchObject({ left: -167, cap: 233, over: 267 });
  });
});

describe("gastos essenciais do mês", () => {
  // categorias 1 e 2 são essenciais; a 3 não.
  // Regra revista: o que sobra desconta do limite os essenciais E o resto já gasto (antes só os essenciais).
  const essential = new Set([1, 2]);
  const out = (cents: number, categoryId: number, month = "2026-12"): Item => ({ ...income(month, cents), type: "out", categoryId });
  it("sem lançamentos, tudo zero e sem percentual", () => {
    expect(essentialSummary([], essential, m("2026-12"), 70)).toEqual({ cap: 0, spent: 0, share: null, other: 0, otherShare: null, otherIn: 0, otherInShare: null, left: 0, leftShare: null });
  });
  it("separa essenciais e o resto; sobra o limite menos os dois", () => {
    // entrou 12.035,72; limite de 70% = 8.425,00; essenciais 6.000; resto 2.000; outro mês fica fora
    const items = [income("2026-12", 1203572), out(450000, 1), out(150000, 2), out(200000, 3), out(99999, 1, "2026-11")];
    expect(essentialSummary(items, essential, m("2026-12"), 70)).toEqual({
      cap: 842500, spent: 600000, share: 600000 / 842500, other: 200000, otherShare: 200000 / 842500, otherIn: 200000, otherInShare: 200000 / 842500, left: 42500, leftShare: 42500 / 842500,
    });
  });
  it("com o resto, passa do limite mesmo com essenciais dentro dele", () => {
    // limite 8.425; essenciais 3.359,80; resto 11.130,54 → passou 6.065,34
    const items = [income("2026-12", 1685000), out(335980, 1), out(1113054, 3)];
    expect(essentialSummary(items, essential, m("2026-12"), 50)).toMatchObject({ cap: 842500, spent: 335980, other: 1113054, left: -606534 });
  });
  it("o resto que cabe no limite é só o que sobrou depois dos essenciais; o excesso fica de fora", () => {
    // limite 7.260; essenciais 6.309,54; resto 10.842,34 → cabem 950,46 do resto
    const items = [income("2026-12", 1320000), out(630954, 1), out(1084234, 3)];
    expect(essentialSummary(items, essential, m("2026-12"), 55)).toMatchObject({ cap: 726000, otherIn: 95046, otherInShare: 95046 / 726000, left: -989188 });
  });
  it("essenciais acima do limite: nada do resto cabe", () => {
    const items = [income("2026-12", 1000), out(700, 1), out(300, 3)];
    expect(essentialSummary(items, essential, m("2026-12"), 50)).toMatchObject({ otherIn: 0, otherInShare: 0 });
  });
  it("sem entradas no mês não há limite: os percentuais ficam vazios", () => {
    expect(essentialSummary([out(500, 1), out(300, 3)], essential, m("2026-12"), 70)).toEqual({ cap: 0, spent: 500, share: null, other: 300, otherShare: null, otherIn: 0, otherInShare: null, left: -800, leftShare: null });
  });
  it("nenhuma categoria essencial: tudo conta como resto", () => {
    expect(essentialSummary([income("2026-12", 1000), out(300, 1)], new Set(), m("2026-12"), 50)).toMatchObject({ spent: 0, other: 300, left: 200, leftShare: 0.4 });
  });
});

describe("barra dos gastos essenciais", () => {
  it("dentro do limite: nada em vermelho e a barra vai até o limite", () => {
    expect(essentialBar(1000, 300, 200)).toEqual({ scale: 1000, spent: 300, other: 200, left: 500, over: 0 });
  });
  it("sem gastos: a barra toda é o que sobra", () => {
    expect(essentialBar(1000, 0, 0)).toEqual({ scale: 1000, spent: 0, other: 0, left: 1000, over: 0 });
  });
  it("exatamente no limite: nada em vermelho", () => {
    expect(essentialBar(1000, 600, 400)).toEqual({ scale: 1000, spent: 600, other: 400, left: 0, over: 0 });
  });
  it("o resto passa do limite: só o que passou fica em vermelho", () => {
    // limite 1000; essenciais 300; resto 1200 → cabem 700 do resto; 500 passam
    expect(essentialBar(1000, 300, 1200)).toEqual({ scale: 1500, spent: 300, other: 700, left: 0, over: 500 });
  });
  it("os essenciais sozinhos passam do limite: o excesso deles é vermelho e o resto todo também", () => {
    expect(essentialBar(1000, 1300, 200)).toEqual({ scale: 1500, spent: 1000, other: 0, left: 0, over: 500 });
  });
  it("as partes sempre somam o gasto total", () => {
    for (const [cap, spent, other] of [[1000, 300, 1200], [1000, 1300, 200], [500, 0, 900], [0, 400, 100], [1000, 0, 0]] as const) {
      const bar = essentialBar(cap, spent, other);
      expect(bar.spent + bar.other + bar.over).toBe(spent + other);
      expect(bar.spent + bar.other + bar.left + bar.over).toBe(bar.scale);
      expect(bar.scale).toBe(Math.max(cap, spent + other));
    }
  });
});

describe("totais do ano", () => {
  const rows = [
    { month: m("2026-01"), inc: 1000, out: 400 },
    { month: m("2026-12"), inc: 500, out: 900 },
    { month: m("2027-01"), inc: 0, out: 300 },
  ];
  it("soma só até o mês atual", () => {
    expect(yearTotals(rows, m("2026-12"))).toEqual({ inc: 1500, out: 1300, left: 200 });
  });
  it("ano futuro inteiro fica zerado", () => {
    expect(yearTotals(rows, m("2025-06"))).toEqual({ inc: 0, out: 0, left: 0 });
  });
});

describe("lista de saídas por cartão", () => {
  const out = (name: string, cents: number, cardId?: number): Item => ({ ...income("2026-12", cents), type: "out", name, cardId });
  it("separa os lançamentos diretos e agrupa o cartão na ordem em que aparece", () => {
    const list = [out("Luz", 100), out("Uber", 20, 2), out("Aluguel", 900), out("Pão", 5, 1), out("Táxi", 30, 2)];
    expect(splitByCard(list)).toEqual({
      direct: [list[0], list[2]],
      cards: [{ cardId: 2, cents: 50, items: [list[1], list[4]] }, { cardId: 1, cents: 5, items: [list[3]] }],
    });
  });
  it("lista vazia", () => {
    expect(splitByCard([])).toEqual({ direct: [], cards: [] });
  });
});

describe("aba da home na URL", () => {
  it.each([["ano", "ano"], ["mes", "mes"], [undefined, "mes"], ["ANO", "mes"], [["ano", "mes"], "mes"], ["x", "mes"]])("%s vira %s", (raw, view) => {
    expect(homeView(raw)).toBe(view);
  });
});

describe("gráfico", () => {
  it("interrompe a linha nos vazios", () => {
    expect(linePath([0, null, 10], 0, 10)).toBe("M100.0 100.00 M500.0 0.00");
  });
  it("escala cobre o máximo", () => {
    expect(niceScale(0, 1_030_000).hi).toBeGreaterThanOrEqual(1_030_000);
  });
});

describe("importação", () => {
  const ctx = { cards: [{ id: 3, name: "Nubank", closeDay: 28, dueDay: 5 }], me: 1 };
  it("separa itens válidos dos inválidos", () => {
    const plan = planImport(JSON.stringify({ gastos: [
      { nome: "Luz", valor: 180.5, mes: "2026-12", pessoa: "outra pessoa" },
      { nome: "TV", valor: "3.000,00", data: "2026-12-10", cartao: "nubank", parcelas: 10 },
      { nome: "x", valor: 1, mes: "2026-13" },
      { valor: 2 },
      { nome: "y", valor: 5, cartao: "Outro" },
    ] }), ctx);
    if ("fatal" in plan) throw new Error(plan.fatal);
    expect(plan.rows).toHaveLength(2);
    expect(plan.rows[0]).toMatchObject({ userId: 1, category: "Outros", cents: 18050 });
    expect(plan.rows[1]).toMatchObject({ kind: "purchase", cardId: 3, firstMonth: m("2026-12") });
    expect(plan.errors).toHaveLength(3);
  });
  it("recusa arquivo quebrado", () => {
    expect(planImport("nope", ctx)).toEqual({ fatal: "O arquivo não é um JSON válido." });
  });
});

describe("máscara e valor inicial", () => {
  it("formata a digitação pelos centavos", () => {
    expect(["1", "123456", "1.234,567", "0", "abc"].map(maskMoney)).toEqual(["0,01", "1.234,56", "12.345,67", "", ""]);
    expect(parseMoney(maskMoney("123456"))).toBe(123456);
  });
  it("conta o valor inicial no guardado, mas não na média", () => {
    const now = 2026 * 12 + 11;
    const goal = { id: 9, name: "x", target: 100000, initial: 70000, start: now, due: null };
    const info = goalInfo(goal, [{ id: 1, goalId: 9, month: now, cents: 10000, userId: 1 }], now);
    expect(info).toMatchObject({ saved: 80000, avg: 10000, need: 2 });
  });
});

describe("uso das categorias", () => {
  const base = { today: "2026-12-22", me: 1, limitPct: 70, users: [], categories: [], cards: [], goals: [], moves: [] };
  it("conta lançamentos e compras; compra parcelada conta uma vez", () => {
    const entries = [
      { id: 1, type: "out" as const, name: "Luz", cents: 100, month: m("2026-11"), categoryId: 1, userId: 1 },
      { id: 2, type: "out" as const, name: "Luz", cents: 100, month: m("2026-12"), categoryId: 1, userId: 1 },
      { id: 3, type: "in" as const, name: "Salário", cents: 100, month: m("2026-12"), categoryId: 5, userId: 1 },
    ];
    const purchases = [{ id: 1, cardId: 1, name: "TV", cents: 1000, installments: 10, date: "2026-12-10", categoryId: 1, userId: 1 }];
    const usage = categoryUsage({ ...base, recurring: [], entries, purchases });
    expect(usage.get(1)).toBe(3);
    expect(usage.get(5)).toBe(1);
    expect(usage.get(2) ?? 0).toBe(0);
  });
  it("sem nada lançado, nenhuma categoria em uso", () => {
    expect(categoryUsage({ ...base, recurring: [], entries: [], purchases: [] }).size).toBe(0);
  });
});

describe("totais por mês", () => {
  it("soma um tipo em cada mês pedido, com zero onde não há nada, virando o ano", () => {
    const items = [income("2026-12", 500), income("2026-12", 250), income("2027-01", 100), { ...income("2026-12", 999), type: "out" as const }];
    expect(monthTotals(items, "in", [m("2026-11"), m("2026-12"), m("2027-01")])).toEqual([0, 750, 100]);
    expect(monthTotals([], "in", [m("2026-12")])).toEqual([0]);
  });
});

describe("limite mês a mês", () => {
  const ch = (s: string, pct: number) => ({ month: m(s), pct });
  it("sem mudanças vale o percentual base", () => {
    expect(limitFor(70, [], m("2026-12"))).toBe(70);
  });
  it("antes da primeira mudança vale o base; do mês dela em diante, a mudança", () => {
    const changes = [ch("2026-12", 55)];
    expect(limitFor(70, changes, m("2026-11"))).toBe(70);
    expect(limitFor(70, changes, m("2026-12"))).toBe(55);
    expect(limitFor(70, changes, m("2027-03"))).toBe(55);
  });
  it("vale a mudança mais recente até o mês, mesmo fora de ordem e na virada de ano", () => {
    const changes = [ch("2027-02", 40), ch("2026-12", 55), ch("2027-01", 60)];
    expect(limitFor(70, changes, m("2026-12"))).toBe(55);
    expect(limitFor(70, changes, m("2027-01"))).toBe(60);
    expect(limitFor(70, changes, m("2027-02"))).toBe(40);
    expect(limitFor(70, changes, m("2030-06"))).toBe(40);
  });
  it("resumo do ano e faturas usam o limite de cada mês", () => {
    const items = [income("2026-01", 10000), income("2026-02", 10000)];
    const pctOf = (month: number) => limitFor(70, [ch("2026-02", 50)], month);
    const rows = yearOverview({ items, moves: [], year: 2026, pctOf, now: m("2026-12") });
    expect([rows[0].limit, rows[1].limit]).toEqual([7000, 5000]);
    const inv = invoiceRows({ items, invoiceItems: [], range: [m("2026-01"), m("2026-02")], pctOf, now: m("2026-12") });
    expect([inv[0].limit, inv[1].limit]).toEqual([7000, 5000]);
  });
});

describe("importação: campos que não são texto nem número", () => {
  const plan = (item: object) => planImport(JSON.stringify([item]), { cards: [{ id: 1, name: "Azul", closeDay: 10, dueDay: 17 }], me: 1 });
  const base = { nome: "Pão", valor: 10, mes: "2026-12" };

  it("recusa nome que é objeto ou lista, em vez de gravar [object Object]", () => {
    for (const nome of [{}, ["a"], true])
      expect(plan({ ...base, nome })).toEqual({ rows: [], errors: ["Item 1: sem nome"] });
  });
  it("categoria que é objeto cai em Outros", () => {
    expect(plan({ ...base, categoria: {} })).toMatchObject({ rows: [{ category: "Outros" }] });
  });
  it("nome e categoria numéricos continuam aceitos", () => {
    expect(plan({ ...base, nome: 7, categoria: 8 })).toMatchObject({ rows: [{ name: "7", category: "8" }] });
  });
  it("valor em lista é inválido", () => {
    expect(plan({ ...base, valor: [10] })).toEqual({ rows: [], errors: ["Item 1 (Pão): valor inválido"] });
  });
});

describe("parseMoney com entrada que não é texto", () => {
  it("devolve null em vez de quebrar", () => {
    expect(parseMoney(undefined)).toBeNull();
    expect(parseMoney(null)).toBeNull();
  });
});
