import { isDate, monthIndex } from "./format";
import type { Card, Item, Purchase } from "./types";

/** Mês em que a fatura é paga. Compra no dia do fechamento ou depois vai para a fatura seguinte. */
export function firstInvoice(card: Pick<Card, "closeDay" | "dueDay">, date: string): number | null {
  if (!isDate(date)) return null;
  const day = Number(date.slice(8));
  return monthIndex(date) + (day >= card.closeDay ? 1 : 0) + (card.dueDay <= card.closeDay ? 1 : 0);
}

/** Divide em centavos; o resto fica na primeira parcela. */
export function split(cents: number, n: number): number[] {
  const each = Math.floor(cents / n);
  return Array.from({ length: n }, (_, k) => (k ? each : cents - each * (n - 1)));
}

export function parcels(cards: Card[], purchases: Purchase[]): Item[] {
  const byId = new Map(cards.map((c) => [c.id, c]));
  return purchases.flatMap((p) => {
    const card = byId.get(p.cardId);
    const first = card ? firstInvoice(card, p.date) : null;
    if (first === null) return [];
    return split(p.cents, p.installments).map((cents, k): Item => ({
      type: "out", name: p.name, cents, month: first + k, categoryId: p.categoryId, userId: p.userId,
      purchaseId: p.id, cardId: p.cardId, installment: k + 1, installments: p.installments,
    }));
  });
}
