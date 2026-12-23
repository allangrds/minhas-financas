import { firstInvoice } from "./cards";
import { isDate, isMonth, monthIndex, parseMoney } from "./format";
import { must } from "./must";
import type { Card } from "./types";

export type ImportRow =
  | { kind: "entry"; name: string; cents: number; month: number; category: string; userId: number }
  | { kind: "purchase"; name: string; cents: number; date: string; installments: number; cardId: number; firstMonth: number; category: string; userId: number };

export type ImportPlan = { rows: ImportRow[]; errors: string[] };
export const MAX_IMPORT_ITEMS = 2000;

/** Só texto e número viram texto; objeto, lista ou booleano contam como campo vazio. */
const str = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");

export function planImport(text: string, ctx: { cards: Card[]; me: number }): ImportPlan | { fatal: string } {
  let data: unknown;
  try { data = JSON.parse(text.replace(/^\uFEFF/, "")); } catch { return { fatal: "O arquivo não é um JSON válido." }; }
  const list = Array.isArray(data) ? data : (data as { gastos?: unknown } | null)?.gastos;
  if (!Array.isArray(list) || !list.length) return { fatal: "O arquivo precisa ter uma lista de gastos." };
  if (list.length > MAX_IMPORT_ITEMS) return { fatal: `Importe no máximo ${MAX_IMPORT_ITEMS} gastos por vez.` };

  const same = (a: string, b: string) => a.toLowerCase() === b.trim().toLowerCase();
  const rows: ImportRow[] = [];
  const errors: string[] = [];
  list.forEach((raw, k) => {
    const it = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const name = str(it.nome).trim().slice(0, 80);
    const fail = (why: string) => errors.push(`Item ${k + 1}${name ? ` (${name})` : ""}: ${why}`);
    if (!name) return fail("sem nome");
    const cents = typeof it.valor === "number" ? parseMoney(it.valor.toFixed(2)) : parseMoney(str(it.valor));
    if (cents === null) return fail("valor inválido");
    const category = (str(it.categoria).trim() || "Outros").slice(0, 40);
    const userId = ctx.me;
    const date = str(it.data);
    if (it.cartao) {
      const card = ctx.cards.find((c) => same(c.name, str(it.cartao)));
      if (!card) return fail(`cartão "${str(it.cartao)}" não cadastrado`);
      if (!isDate(date)) return fail("compra no cartão precisa de data (AAAA-MM-DD)");
      const installments = it.parcelas === undefined ? 1 : Number(it.parcelas);
      if (!Number.isInteger(installments) || installments < 1 || installments > 48) return fail("parcelas deve ser de 1 a 48");
      rows.push({ kind: "purchase", name, cents, date, installments, cardId: card.id, firstMonth: must(firstInvoice(card, date)), category, userId });
      return;
    }
    const month = it.mes ? str(it.mes) : isDate(date) ? date.slice(0, 7) : "";
    if (!isMonth(month)) return fail("informe mes (AAAA-MM) ou data (AAAA-MM-DD)");
    rows.push({ kind: "entry", name, cents, month: monthIndex(month), category, userId });
  });
  return { rows, errors };
}
