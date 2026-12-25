// Contas recorrentes: os meses não são gravados um a um, são calculados a partir da série, como as parcelas do cartão.
import type { EntryValues, Item, Recurrence } from "./types";

/** Último mês calculado para contas sem fim: dezembro do ano atual + 15, o alcance do seletor de mês. */
export const horizon = (today: string) => (Number(today.slice(0, 4)) + 15) * 12 + 11;

/** O que vale no mês: o ajuste só dele ou o reajuste mais recente até ele. `null` se a conta não cai nesse mês. */
export function valuesAt(series: Recurrence, month: number): EntryValues | null {
  if (month < series.start || (series.end !== null && month > series.end)) return null;
  const only = series.exceptions.find((e) => e.month === month);
  if (only) return only.value;
  let found: Recurrence["changes"][number] | undefined;
  for (const c of series.changes) if (c.month <= month && (!found || c.month > found.month)) found = c;
  return found ? { name: found.name, cents: found.cents, categoryId: found.categoryId } : null;
}

export function occurrences(list: Recurrence[], until: number): Item[] {
  return list.flatMap((series) => {
    const items: Item[] = [];
    const last = Math.min(series.end ?? until, until);
    for (let month = series.start; month <= last; month++) {
      const values = valuesAt(series, month);
      if (values) items.push({ ...values, type: series.type, userId: series.userId, month, recurrenceId: series.id });
    }
    return items;
  });
}
