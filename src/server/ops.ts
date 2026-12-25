// Operações no banco com validação. Sem dependência do Next, para poderem ser testadas.
import { and, eq, gt, gte, sql } from "drizzle-orm";
import type { Db } from "../db";
import * as t from "../db/schema";
import { firstInvoice } from "../domain/cards";
import { isDate, isMonth, monthIndex, monthIso, sameName } from "../domain/format";
import { limitFor } from "../domain/limits";
import { must } from "../domain/must";
import { valuesAt } from "../domain/recurring";
import { planImport } from "../domain/import";
import type { AppData, Kind, Recurrence } from "../domain/types";

export class Invalid extends Error {}
// o tipo não vale em tempo de execução: o valor chega da tela e é conferido
const KINDS: string[] = ["in", "out"];
const check: (ok: unknown, message: string) => asserts ok = (ok, message) => { if (!ok) throw new Invalid(message); };

const text = (v: unknown, what: string, max = 80) => {
  const s = typeof v === "string" ? v.trim() : "";
  check(s && s.length <= max, `Informe ${what} (até ${max} caracteres).`);
  return s;
};
const cents = (v: unknown) => {
  check(Number.isInteger(v) && (v as number) > 0 && (v as number) <= 100_000_000_000, "Informe um valor maior que zero.");
  return v as number;
};
const int = (v: unknown, min: number, max: number, message: string) => {
  check(Number.isInteger(v) && (v as number) >= min && (v as number) <= max, message);
  return v as number;
};
const month = (v: unknown) => { check(typeof v === "string" && isMonth(v), "Informe o mês."); return v; };

const userOk = (db: Db, id: number) => { check(db.select().from(t.users).where(eq(t.users.id, id)).get(), "Pessoa não encontrada."); return id; };
const categoryOk = (db: Db, id: number, type: Kind, message = "Escolha uma categoria.") => {
  check(db.select().from(t.categories).where(and(eq(t.categories.id, id), eq(t.categories.type, type))).get(), message);
  return id;
};

/** A pessoa concluiu ou pulou o guia de primeiro acesso. */
export function finishOnboarding(db: Db, userId: number) {
  db.update(t.users).set({ onboarded: true }).where(eq(t.users.id, userOk(db, userId))).run();
}

/** O tour das telas já apareceu para a pessoa: não abre sozinho de novo. */
export function finishTour(db: Db, userId: number) {
  db.update(t.users).set({ toured: true }).where(eq(t.users.id, userOk(db, userId))).run();
}

/** As contas recorrentes (todas, ou a de um id), com os meses já como índice. */
function loadRecurring(db: Db, id?: number): Recurrence[] {
  const changes = db.select().from(t.recurrenceChanges).all();
  const exceptions = db.select().from(t.recurrenceExceptions).all();
  return db.select().from(t.recurrences).where(id === undefined ? undefined : eq(t.recurrences.id, id)).orderBy(t.recurrences.id).all().map((r) => ({
    ...r, start: monthIndex(r.start), end: r.end ? monthIndex(r.end) : null,
    changes: changes.filter((c) => c.recurrenceId === r.id).map((c) => ({ month: monthIndex(c.month), name: c.name, cents: c.cents, categoryId: c.categoryId })),
    exceptions: exceptions.filter((e) => e.recurrenceId === r.id).map((e) => ({
      month: monthIndex(e.month),
      value: e.skipped ? null : { name: must(e.name), cents: must(e.cents), categoryId: must(e.categoryId) },
    })),
  }));
}

export function loadData(db: Db, me: number, today: string): AppData {
  return {
    today, me,
    limitPct: must(db.select().from(t.settings).get()).limitPct,
    limitChanges: db.select().from(t.limitChanges).all().map((c) => ({ month: monthIndex(c.month), pct: c.pct })),
    users: db.select({ id: t.users.id, name: t.users.name }).from(t.users).orderBy(t.users.id).all(),
    categories: db.select().from(t.categories).orderBy(t.categories.id).all(),
    entries: db.select().from(t.entries).orderBy(t.entries.id).all().map((e) => ({ ...e, month: monthIndex(e.month) })),
    recurring: loadRecurring(db),
    cards: db.select().from(t.cards).orderBy(t.cards.id).all(),
    purchases: db.select().from(t.purchases).orderBy(t.purchases.id).all(),
    goals: db.select().from(t.goals).orderBy(t.goals.id).all().map((g) => ({ ...g, start: monthIndex(g.start), due: g.due ? monthIndex(g.due) : null })),
    moves: db.select().from(t.goalMoves).orderBy(t.goalMoves.id).all().map((m) => ({ ...m, month: monthIndex(m.month) })),
  };
}

const MAX_REPEAT = 60;
type EntryFields = { name: string; cents: number; month: string; categoryId: number };
/** Valida os campos editáveis de um lançamento. */
const entryFields = (db: Db, type: Kind, i: EntryFields) => ({
  name: text(i.name, "o nome"), cents: cents(i.cents), month: month(i.month),
  categoryId: categoryOk(db, i.categoryId, type),
});
const entryOk = (db: Db, id: number) => {
  const entry = db.select().from(t.entries).where(eq(t.entries.id, id)).get();
  check(entry, "Lançamento não encontrado.");
  return entry;
};

type EntryRow = ReturnType<typeof entryFields> & { type: Kind; userId: number };
/** `times` = quantos meses; null = sem fim. */
function insertSeries(db: Db, row: EntryRow, times: number | null) {
  const { type, userId, month: start, name, cents: value, categoryId } = row;
  const end = times === null ? null : monthIso(monthIndex(start) + times - 1);
  const recurrenceId = db.insert(t.recurrences).values({ type, userId, start, end }).returning({ id: t.recurrences.id }).get().id;
  db.insert(t.recurrenceChanges).values({ recurrenceId, month: start, name, cents: value, categoryId }).run();
}
const repeatTimes = (v: unknown, min: number) => (v === null ? null : int(v, min, MAX_REPEAT, `Repita por ${min} a ${MAX_REPEAT} meses.`));

/** `repeat`: 1 (ou ausente) é um lançamento solto; mais que isso, ou null (sem fim), é uma conta recorrente. */
export function addEntry(db: Db, i: EntryFields & { type: Kind; userId: number; repeat?: number | null }) {
  check(KINDS.includes(i.type), "Tipo inválido.");
  const times = repeatTimes(i.repeat === undefined ? 1 : i.repeat, 1);
  const row = { ...entryFields(db, i.type, i), type: i.type, userId: userOk(db, i.userId) };
  if (times === 1) db.insert(t.entries).values(row).run();
  else db.transaction(() => insertSeries(db, row, times));
}
/** Um lançamento solto passa a se repetir a partir do mês informado. */
export function makeRecurring(db: Db, id: number, i: EntryFields & { repeat: number | null }) {
  const { type, userId } = entryOk(db, id);
  const times = repeatTimes(i.repeat, 2);
  const row = { ...entryFields(db, type, i), type, userId };
  db.transaction(() => {
    insertSeries(db, row, times);
    deleteEntry(db, id);
  });
}

export type Scope = "one" | "forward";
/** Um mês de uma conta recorrente. */
export type Occurrence = { id: number; month: string };
/** A série, desde que ela caia no mês (dentro do período e não excluída). */
const occurrenceOk = (db: Db, { id, month: at }: Occurrence, scope: Scope) => {
  const m = monthIndex(month(at));
  check(["one", "forward"].includes(scope), "Escolha para quais meses vale.");
  const series = loadRecurring(db, id).at(0);
  check(series && valuesAt(series, m), "Lançamento não encontrado.");
  return { series, m };
};
const exceptionsOf = (id: number) => eq(t.recurrenceExceptions.recurrenceId, id);

/** Edita a conta num mês: só nele, ou dele em diante (substitui o que vinha depois, menos os meses excluídos). */
export function updateOccurrence(db: Db, target: Occurrence, i: Omit<EntryFields, "month">, scope: Scope) {
  const { id, month: at } = target;
  const { series } = occurrenceOk(db, target, scope);
  const { name, cents: value, categoryId } = entryFields(db, series.type, { ...i, month: at });
  const values = { name, cents: value, categoryId };
  db.transaction(() => {
    if (scope === "one") {
      db.insert(t.recurrenceExceptions).values({ recurrenceId: id, month: at, ...values })
        .onConflictDoUpdate({ target: [t.recurrenceExceptions.recurrenceId, t.recurrenceExceptions.month], set: values }).run();
      return;
    }
    db.delete(t.recurrenceChanges).where(and(eq(t.recurrenceChanges.recurrenceId, id), gt(t.recurrenceChanges.month, at))).run();
    db.delete(t.recurrenceExceptions).where(and(exceptionsOf(id), gte(t.recurrenceExceptions.month, at), eq(t.recurrenceExceptions.skipped, false))).run();
    db.insert(t.recurrenceChanges).values({ recurrenceId: id, month: at, ...values })
      .onConflictDoUpdate({ target: [t.recurrenceChanges.recurrenceId, t.recurrenceChanges.month], set: values }).run();
  });
}

/** Série com fim e sem nenhum mês restante deixa de existir. */
function dropIfEmpty(db: Db, id: number) {
  const series = loadRecurring(db, id).at(0);
  if (!series || series.end === null) return;
  for (let m = series.start; m <= series.end; m++) if (valuesAt(series, m)) return;
  db.delete(t.recurrences).where(eq(t.recurrences.id, id)).run();
}

/** Exclui só o mês, ou encerra a conta no mês anterior (no primeiro mês, apaga a conta). */
export function deleteOccurrence(db: Db, target: Occurrence, scope: Scope) {
  const { id, month: at } = target;
  const { series, m } = occurrenceOk(db, target, scope);
  db.transaction(() => {
    if (scope === "one") {
      const skip = { skipped: true, name: null, cents: null, categoryId: null };
      db.insert(t.recurrenceExceptions).values({ recurrenceId: id, month: at, ...skip })
        .onConflictDoUpdate({ target: [t.recurrenceExceptions.recurrenceId, t.recurrenceExceptions.month], set: skip }).run();
    } else if (m <= series.start) {
      db.delete(t.recurrences).where(eq(t.recurrences.id, id)).run();
    } else {
      db.update(t.recurrences).set({ end: monthIso(m - 1) }).where(eq(t.recurrences.id, id)).run();
      db.delete(t.recurrenceChanges).where(and(eq(t.recurrenceChanges.recurrenceId, id), gte(t.recurrenceChanges.month, at))).run();
      db.delete(t.recurrenceExceptions).where(and(exceptionsOf(id), gte(t.recurrenceExceptions.month, at))).run();
    }
    dropIfEmpty(db, id);
  });
}
/** Edita nome, valor, mês e categoria. Tipo e responsável não mudam. */
export function updateEntry(db: Db, id: number, i: EntryFields) {
  const entry = entryOk(db, id);
  db.update(t.entries).set(entryFields(db, entry.type, i)).where(eq(t.entries.id, id)).run();
}
export const deleteEntry = (db: Db, id: number) => void db.delete(t.entries).where(eq(t.entries.id, id)).run();

export function addCategory(db: Db, type: Kind, raw: string): number {
  check(KINDS.includes(type), "Tipo inválido.");
  const name = text(raw, "o nome da categoria", 40);
  const found = db.select().from(t.categories).where(eq(t.categories.type, type)).all().find((c) => sameName(c.name, name));
  if (found) return found.id;
  return db.insert(t.categories).values({ type, name }).returning({ id: t.categories.id }).get().id;
}

export function setCategoryEssential(db: Db, id: number, essential: unknown) {
  categoryOk(db, id, "out", "Escolha uma categoria de saída.");
  db.update(t.categories).set({ essential: essential === true }).where(eq(t.categories.id, id)).run();
}

export function renameCategory(db: Db, id: number, raw: string) {
  const cat = db.select().from(t.categories).where(eq(t.categories.id, id)).get();
  check(cat, "Categoria não encontrada.");
  const name = text(raw, "o nome da categoria", 40);
  const others = db.select().from(t.categories).where(eq(t.categories.type, cat.type)).all().filter((c) => c.id !== id);
  check(!others.some((c) => sameName(c.name, name)), "Já existe uma categoria com esse nome.");
  db.update(t.categories).set({ name }).where(eq(t.categories.id, id)).run();
}

const categoryInUse = (db: Db, id: number) =>
  db.select().from(t.entries).where(eq(t.entries.categoryId, id)).get() || db.select().from(t.purchases).where(eq(t.purchases.categoryId, id)).get() ||
  db.select().from(t.recurrenceChanges).where(eq(t.recurrenceChanges.categoryId, id)).get() ||
  db.select().from(t.recurrenceExceptions).where(eq(t.recurrenceExceptions.categoryId, id)).get();

export function deleteCategory(db: Db, id: number) {
  const cat = db.select().from(t.categories).where(eq(t.categories.id, id)).get();
  if (!cat) return;
  check(!categoryInUse(db, id), "Esta categoria tem lançamentos e não pode ser excluída.");
  const total = db.select({ n: sql<number>`count(*)` }).from(t.categories).where(eq(t.categories.type, cat.type)).get();
  check(must(total).n > 1, "Mantenha pelo menos uma categoria.");
  db.delete(t.categories).where(eq(t.categories.id, id)).run();
}

export function saveCard(db: Db, i: { id?: number; name: string; closeDay: number; dueDay: number; initial?: { cents: number; month: string; userId: number } }): number {
  const days = "Os dias de fechamento e vencimento vão de 1 a 31.";
  const values = { name: text(i.name, "o nome do cartão", 40), closeDay: int(i.closeDay, 1, 31, days), dueDay: int(i.dueDay, 1, 31, days) };
  check(!db.select().from(t.cards).all().some((c) => c.id !== i.id && sameName(c.name, values.name)), "Já existe um cartão com esse nome.");
  if (i.id) {
    db.update(t.cards).set(values).where(eq(t.cards.id, i.id)).run();
    return i.id;
  }
  return db.transaction(() => {
    const cardId = db.insert(t.cards).values(values).returning({ id: t.cards.id }).get().id;
    if (i.initial) {
      // valor que já estava na fatura: uma compra à vista, datada para cair no mês escolhido
      const offset = values.closeDay === 1 ? 1 : 0;
      const date = `${monthIso(monthIndex(month(i.initial.month)) - offset)}-01`;
      addPurchase(db, { cardId, name: "Valor já na fatura", cents: i.initial.cents, installments: 1, date, categoryId: addCategory(db, "out", "Outros"), userId: i.initial.userId });
    }
    return cardId;
  });
}
export const deleteCard = (db: Db, id: number) => void db.delete(t.cards).where(eq(t.cards.id, id)).run();

type PurchaseFields = { name: string; cents: number; installments: number; date: string; categoryId: number };
const purchaseFields = (db: Db, i: PurchaseFields) => {
  check(isDate(i.date), "Informe a data da compra.");
  return {
    name: text(i.name, "a descrição"), cents: cents(i.cents), date: i.date,
    installments: int(i.installments, 1, 48, "As parcelas vão de 1 a 48."), categoryId: categoryOk(db, i.categoryId, "out"),
  };
};
const cardOf = (db: Db, id: number) => db.select().from(t.cards).where(eq(t.cards.id, id)).get();

export function addPurchase(db: Db, i: PurchaseFields & { cardId: number; userId: number }) {
  const card = cardOf(db, i.cardId);
  check(card, "Cartão não encontrado.");
  db.insert(t.purchases).values({ ...purchaseFields(db, i), cardId: card.id, userId: userOk(db, i.userId) }).run();
  return monthIso(must(firstInvoice(card, i.date)));
}
/** Edita a compra; as parcelas são recalculadas a partir dela. Devolve o mês da primeira fatura. */
export function updatePurchase(db: Db, id: number, i: PurchaseFields) {
  const purchase = db.select().from(t.purchases).where(eq(t.purchases.id, id)).get();
  check(purchase, "Compra não encontrada.");
  const values = purchaseFields(db, i);
  db.update(t.purchases).set(values).where(eq(t.purchases.id, id)).run();
  return monthIso(must(firstInvoice(must(cardOf(db, purchase.cardId)), values.date)));
}
export const deletePurchase = (db: Db, id: number) => void db.delete(t.purchases).where(eq(t.purchases.id, id)).run();

export function addGoal(db: Db, i: { name: string; target: number; initial?: number; due: string | null }, now: string) {
  if (i.due !== null) check(month(i.due) >= now, "Escolha uma data a partir deste mês.");
  return db.insert(t.goals).values({ name: text(i.name, "o nome", 60), target: cents(i.target), initial: i.initial ? cents(i.initial) : 0, start: now, due: i.due }).returning({ id: t.goals.id }).get().id;
}
/** Edita a meta. A data precisa ser deste mês em diante, salvo se for a mesma que já estava. */
export function updateGoal(db: Db, id: number, i: { name: string; target: number; initial: number; due: string | null }, now: string) {
  const goal = db.select().from(t.goals).where(eq(t.goals.id, id)).get();
  check(goal, "Meta não encontrada.");
  const values = { name: text(i.name, "o nome", 60), target: cents(i.target), initial: i.initial ? cents(i.initial) : 0, due: i.due === null ? null : month(i.due) };
  if (values.due !== null && values.due !== goal.due) check(values.due >= now, "Escolha uma data a partir deste mês.");
  check(savedIn(db, id) - goal.initial + values.initial >= 0, "Com esse valor inicial o guardado ficaria negativo. Exclua a retirada antes.");
  db.update(t.goals).set(values).where(eq(t.goals.id, id)).run();
}
export const setGoalDue = (db: Db, id: number, due: string | null) =>
  void db.update(t.goals).set({ due: due === null ? null : month(due) }).where(eq(t.goals.id, id)).run();
export const deleteGoal = (db: Db, id: number) => void db.delete(t.goals).where(eq(t.goals.id, id)).run();

const savedIn = (db: Db, goalId: number) =>
  (db.select({ n: t.goals.initial }).from(t.goals).where(eq(t.goals.id, goalId)).get()?.n ?? 0) +
  must(db.select({ n: sql<number>`coalesce(sum(cents), 0)` }).from(t.goalMoves).where(eq(t.goalMoves.goalId, goalId)).get()).n;

export function clearGoalInitial(db: Db, id: number) {
  const goal = db.select().from(t.goals).where(eq(t.goals.id, id)).get();
  if (!goal) return;
  check(savedIn(db, id) - goal.initial >= 0, "Excluir esse valor deixaria o guardado negativo. Exclua a retirada antes.");
  db.update(t.goals).set({ initial: 0 }).where(eq(t.goals.id, id)).run();
}

export function addMove(db: Db, i: { goalId: number; month: string; cents: number; withdraw: boolean; userId: number }, now: string) {
  check(db.select().from(t.goals).where(eq(t.goals.id, i.goalId)).get(), "Meta não encontrada.");
  const value = cents(i.cents);
  check(month(i.month) <= now, "Lance apenas até o mês atual.");
  if (i.withdraw) check(value <= savedIn(db, i.goalId), "A retirada é maior que o valor guardado.");
  db.insert(t.goalMoves).values({ goalId: i.goalId, month: i.month, cents: i.withdraw ? -value : value, userId: userOk(db, i.userId) }).run();
}
/** Edita valor, mês e tipo (aporte ou retirada). O responsável não muda e o guardado nunca fica negativo. */
export function updateMove(db: Db, id: number, i: { cents: number; month: string; withdraw: boolean }, now: string) {
  const move = db.select().from(t.goalMoves).where(eq(t.goalMoves.id, id)).get();
  check(move, "Lançamento da meta não encontrado.");
  const value = cents(i.cents);
  check(month(i.month) <= now, "Lance apenas até o mês atual.");
  const signed = i.withdraw ? -value : value;
  const left = savedIn(db, move.goalId) - move.cents + signed;
  check(left >= 0, i.withdraw ? "A retirada é maior que o valor guardado." : "Com esse valor o guardado ficaria negativo. Exclua a retirada antes.");
  db.update(t.goalMoves).set({ cents: signed, month: i.month }).where(eq(t.goalMoves.id, id)).run();
}
export function deleteMove(db: Db, id: number) {
  const move = db.select().from(t.goalMoves).where(eq(t.goalMoves.id, id)).get();
  if (!move) return;
  check(savedIn(db, move.goalId) - move.cents >= 0, "Excluir este aporte deixaria o guardado negativo. Exclua a retirada antes.");
  db.delete(t.goalMoves).where(eq(t.goalMoves.id, id)).run();
}

/**
 * Limite do mês `at`. Do mês atual em diante vale para a frente; num mês que já passou vale só para ele
 * (o mês seguinte ganha uma linha própria com o valor que já tinha).
 */
export function setLimitPct(db: Db, pct: number, at: string, now: string) {
  int(pct, 1, 200, "O limite vai de 1% a 200%.");
  const m = monthIndex(month(at));
  db.transaction((tx) => {
    const base = must(tx.select().from(t.settings).get()).limitPct;
    const changes = tx.select().from(t.limitChanges).all().map((c) => ({ month: monthIndex(c.month), pct: c.pct }));
    const next = monthIso(m + 1);
    if (m < monthIndex(now) && !changes.some((c) => c.month === m + 1))
      tx.insert(t.limitChanges).values({ month: next, pct: limitFor(base, changes, m + 1) }).run();
    tx.insert(t.limitChanges).values({ month: monthIso(m), pct }).onConflictDoUpdate({ target: t.limitChanges.month, set: { pct } }).run();
  });
}

export type ImportReport = { importId: number | null; count: number; errors: string[]; createdCategories: string[]; month: string | null };

export function importExpenses(db: Db, raw: string, me: number): ImportReport {
  check(typeof raw === "string" && raw.length <= 900_000, "O arquivo é grande demais (máximo 900 KB).");
  const plan = planImport(raw, { cards: db.select().from(t.cards).all(), me: userOk(db, me) });
  if ("fatal" in plan) throw new Invalid(plan.fatal);
  return db.transaction(() => {
    const ids = { entries: [] as number[], purchases: [] as number[], categories: [] as number[] };
    const created: string[] = [];
    let last: number | null = null;
    for (const row of plan.rows) {
      const known = db.select().from(t.categories).where(eq(t.categories.type, "out")).all().find((c) => sameName(c.name, row.category));
      let categoryId = known?.id;
      if (!categoryId) {
        categoryId = addCategory(db, "out", row.category);
        ids.categories.push(categoryId);
        created.push(row.category);
      }
      if (row.kind === "entry") {
        ids.entries.push(db.insert(t.entries).values({ type: "out", name: row.name, cents: row.cents, month: monthIso(row.month), categoryId, userId: row.userId }).returning({ id: t.entries.id }).get().id);
        last = row.month;
      } else {
        ids.purchases.push(db.insert(t.purchases).values({ cardId: row.cardId, name: row.name, cents: row.cents, installments: row.installments, date: row.date, categoryId, userId: row.userId }).returning({ id: t.purchases.id }).get().id);
        last = row.firstMonth;
      }
    }
    const count = ids.entries.length + ids.purchases.length;
    const importId = count ? db.insert(t.imports).values({ userId: me, payload: JSON.stringify(ids) }).returning({ id: t.imports.id }).get().id : null;
    return { importId, count, errors: plan.errors, createdCategories: created, month: last === null ? null : monthIso(last) };
  });
}

export function undoImport(db: Db, importId: number) {
  const row = db.select().from(t.imports).where(eq(t.imports.id, importId)).get();
  check(row && !row.undone, "Essa importação já foi desfeita.");
  const ids = JSON.parse(row.payload) as { entries: number[]; purchases: number[]; categories: number[] };
  db.transaction(() => {
    for (const id of ids.entries) deleteEntry(db, id);
    for (const id of ids.purchases) deletePurchase(db, id);
    for (const id of ids.categories) if (!categoryInUse(db, id)) db.delete(t.categories).where(eq(t.categories.id, id)).run();
    db.update(t.imports).set({ undone: 1 }).where(eq(t.imports.id, importId)).run();
  });
}
