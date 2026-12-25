import { parcels } from "./cards";
import { horizon, occurrences } from "./recurring";
import type { AppData, Item, Kind, Move } from "./types";

export const sumOf = (list: { cents: number }[]) => list.reduce((a, x) => a + x.cents, 0);
export const byPerson = <T extends { userId: number }>(list: T[], person: number | null) =>
  person === null ? list : list.filter((x) => x.userId === person);
export const monthsFrom = (first: number, n = 12) => Array.from({ length: n }, (_, k) => first + k);

export function allItems(data: AppData): Item[] {
  const direct: Item[] = data.entries.map(({ id, ...e }) => ({ ...e, entryId: id }));
  return direct.concat(occurrences(data.recurring, horizon(data.today)), parcels(data.cards, data.purchases));
}

/** Quantos lançamentos, contas recorrentes e compras usam cada categoria. Recorrente e parcelada contam uma vez. */
export function categoryUsage(data: Pick<AppData, "entries" | "purchases" | "recurring">) {
  const usage = new Map<number, number>();
  for (const x of [...data.entries, ...data.purchases]) usage.set(x.categoryId, (usage.get(x.categoryId) ?? 0) + 1);
  for (const r of data.recurring) {
    const used = new Set([...r.changes.map((c) => c.categoryId), ...r.exceptions.flatMap((e) => (e.value ? [e.value.categoryId] : []))]);
    for (const id of used) usage.set(id, (usage.get(id) ?? 0) + 1);
  }
  return usage;
}

export const monthTotals = (items: Item[], type: Kind, list: number[]) => list.map((month) => total(items, type, month));

export const total = (items: Item[], type: Kind, month: number) =>
  sumOf(items.filter((x) => x.type === type && x.month === month));

/** Receita lançada; sem lançamento no mês atual ou futuro, a média dos últimos 3 meses. */
export function incomeOf(items: Item[], month: number, now: number) {
  const cents = total(items, "in", month);
  if (cents > 0 || month < now) return { cents, estimated: false };
  const recent = [0, 1, 2].map((k) => total(items, "in", now - k)).filter((v) => v > 0);
  const avg = recent.length ? Math.round(recent.reduce((a, v) => a + v, 0) / recent.length) : 0;
  return { cents: avg, estimated: avg > 0 };
}

export function yearOverview({ items, moves, year, pctOf, now }: { items: Item[]; moves: Move[]; year: number; pctOf: (month: number) => number; now: number }) {
  return monthsFrom(year * 12).map((month) => {
    const inc = total(items, "in", month);
    const out = total(items, "out", month);
    const saved = sumOf(moves.filter((m) => m.month === month));
    const limit = Math.round((inc * pctOf(month)) / 100);
    // meses futuros ainda não "passaram" do limite
    return { month, inc, out, saved, limit, over: month > now ? 0 : Math.max(0, out - limit) };
  });
}

/** Meses já começados e com lançamento: no positivo (sobrou ou empatou), no negativo e quanto faltou, em média, nestes. */
export function balanceCount(rows: { month: number; inc: number; out: number }[], now: number) {
  const active = rows.filter((r) => (r.inc || r.out) && r.month <= now);
  const short = active.filter((r) => r.out > r.inc);
  const avgShort = short.length ? Math.round(short.reduce((a, r) => a + r.out - r.inc, 0) / short.length) : 0;
  return { positive: active.length - short.length, negative: short.length, avgShort };
}

/** Saídas do ano por categoria, da maior para a menor, e a parte das entradas que cada uma levou. Só meses já começados. */
export function categoryRanking(items: Item[], year: number, now: number) {
  const inYear = items.filter((x) => x.month >= year * 12 && x.month <= Math.min(year * 12 + 11, now));
  const income = sumOf(inYear.filter((x) => x.type === "in"));
  const byCategory = new Map<number, number>();
  for (const x of inYear) if (x.type === "out") byCategory.set(x.categoryId, (byCategory.get(x.categoryId) ?? 0) + x.cents);
  const rows = [...byCategory].sort((a, b) => b[1] - a[1])
    .map(([categoryId, cents]) => ({ categoryId, cents, share: income ? cents / income : null }));
  return { income, rows };
}

/** Filtro das listas: a escolha só vale se houver itens dela; senão, mostra tudo. */
export function filterByCategory(items: Item[], chosen: number | null) {
  const ids = [...new Set(items.map((x) => x.categoryId))];
  const active = chosen !== null && ids.includes(chosen) ? chosen : null;
  return { ids, active, list: active === null ? items : items.filter((x) => x.categoryId === active) };
}

/** Onde mais se gastou no cartão entre dois meses (inclusive), juntando o mesmo nome e suas parcelas. */
export function topCardSpends(items: Item[], from: number, to: number, limit = 15) {
  const byName = new Map<string, { name: string; cents: number; count: number }>();
  for (const x of items) {
    if (x.type !== "out" || !x.cardId || x.month < from || x.month > to) continue;
    const name = x.name.replace(/ - Parcelas? \d.*$/, "");
    const key = name.toLocaleLowerCase("pt-BR");
    const found = byName.get(key) ?? { name, cents: 0, count: 0 };
    byName.set(key, { name: found.name, cents: found.cents + x.cents, count: found.count + 1 });
  }
  return [...byName.values()].sort((a, b) => b.cents - a.cents).slice(0, limit);
}

/** Números do mês na home: sobra, limite de gastos, quanto passou dele e quanto foi no cartão. */
export function monthSummary(items: Item[], month: number, pct: number) {
  const inc = total(items, "in", month);
  const out = total(items, "out", month);
  const cap = Math.round((inc * pct) / 100);
  const card = sumOf(items.filter((x) => x.type === "out" && x.cardId && x.month === month));
  return { inc, out, left: inc - out, cap, over: Math.max(0, out - cap), card };
}

/**
 * Gastos essenciais do mês contra o limite de gastos. Só as categorias essenciais descontam:
 * o que sobra é quanto ainda dá para gastar com o resto. Sem entradas, não há percentual.
 */
/** Do limite do mês: quanto foi com essenciais, quanto com o resto e quanto ainda sobra (negativo = passou). */
export function essentialSummary(items: Item[], essential: Set<number>, month: number, pct: number) {
  const { cap } = monthSummary(items, month, pct);
  const out = items.filter((x) => x.type === "out" && x.month === month);
  const spent = sumOf(out.filter((x) => essential.has(x.categoryId)));
  const other = sumOf(out) - spent;
  const left = cap - spent - other;
  const of = (v: number) => (cap ? v / cap : null);
  // do resto, só a parte que coube no limite; o excesso aparece como "passou do limite"
  const otherIn = Math.max(0, Math.min(other, cap - spent));
  return { cap, spent, share: of(spent), other, otherShare: of(other), otherIn, otherInShare: of(otherIn), left, leftShare: of(left) };
}

/**
 * Partes da barra dos essenciais. Até o limite, essenciais, resto e o que ainda sobra (`left`, verde); o que passou do limite
 * (`over`) vem separado para ser desenhado em vermelho. `scale` é o valor que ocupa a barra inteira.
 */
export function essentialBar(cap: number, spent: number, other: number) {
  const within = Math.max(0, cap);
  const spentIn = Math.min(spent, within);
  const otherIn = Math.min(other, within - spentIn);
  return { scale: Math.max(cap, spent + other), spent: spentIn, other: otherIn, left: within - spentIn - otherIn, over: spent + other - spentIn - otherIn };
}

/** Ganhos, gastos e sobra do ano, só até o mês atual. */
export function yearTotals(rows: { month: number; inc: number; out: number }[], now: number) {
  const done = rows.filter((r) => r.month <= now);
  const inc = done.reduce((a, r) => a + r.inc, 0);
  const out = done.reduce((a, r) => a + r.out, 0);
  return { inc, out, left: inc - out };
}

/** Lançamentos diretos de um lado; compras agrupadas por cartão, na ordem em que aparecem. */
export function splitByCard(items: Item[]) {
  const direct: Item[] = [];
  const cards = new Map<number, { cardId: number; cents: number; items: Item[] }>();
  for (const x of items) {
    if (!x.cardId) { direct.push(x); continue; }
    const group = cards.get(x.cardId) ?? { cardId: x.cardId, cents: 0, items: [] };
    group.cents += x.cents;
    group.items.push(x);
    cards.set(x.cardId, group);
  }
  return { direct, cards: [...cards.values()] };
}

export type HomeView = "mes" | "ano";
/** Aba da home a partir de ?visao=; qualquer outro valor abre o mês. */
export const homeView = (raw: unknown): HomeView => (raw === "ano" ? "ano" : "mes");

export function invoiceRows({ items, invoiceItems, range, pctOf, now }: { items: Item[]; invoiceItems: Item[]; range: number[]; pctOf: (month: number) => number; now: number }) {
  return range.map((month) => {
    const value = sumOf(invoiceItems.filter((x) => x.month === month));
    const income = incomeOf(items, month, now);
    return { month, value, income: income.cents, estimated: income.estimated, limit: Math.round((income.cents * pctOf(month)) / 100) };
  });
}

export const percent = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "—");

/** Primeiro e último índice (exclusivo) a desenhar: do primeiro dado até o mês atual ou o último lançado. */
export function drawnRange(hasData: boolean[], currentIndex: number): [number, number] {
  const first = hasData.indexOf(true);
  if (first < 0) return [0, 0];
  return [first, Math.max(hasData.lastIndexOf(true), Math.min(hasData.length - 1, currentIndex)) + 1];
}
