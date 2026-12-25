export type Kind = "in" | "out";
export type User = { id: number; name: string };
export type Category = { id: number; type: Kind; name: string; essential: boolean };
export type Entry = { id: number; type: Kind; name: string; cents: number; month: number; categoryId: number; userId: number };
export type EntryValues = { name: string; cents: number; categoryId: number };
/**
 * Conta que se repete todo mês, de `start` até `end` (null = sem fim). Cada item de `changes` vale do mês dele em diante;
 * `exceptions` vale só para o mês (`value` null = excluída naquele mês).
 */
export type Recurrence = {
  id: number; type: Kind; userId: number; start: number; end: number | null;
  changes: (EntryValues & { month: number })[];
  exceptions: { month: number; value: EntryValues | null }[];
};
export type Card = { id: number; name: string; closeDay: number; dueDay: number };
export type Purchase = { id: number; cardId: number; name: string; cents: number; installments: number; date: string; categoryId: number; userId: number };
export type Goal = { id: number; name: string; target: number; initial: number; start: number; due: number | null };
export type Move = { id: number; goalId: number; month: number; cents: number; userId: number };

/** Um valor que cai em um mês: lançamento direto, mês de uma conta recorrente ou parcela de cartão. */
export type Item = {
  type: Kind; name: string; cents: number; month: number; categoryId: number; userId: number;
  entryId?: number; recurrenceId?: number; purchaseId?: number; cardId?: number; installment?: number; installments?: number;
};

export type AppData = {
  today: string; me: number; limitPct: number; limitChanges: { month: number; pct: number }[];
  users: User[]; categories: Category[]; entries: Entry[]; recurring: Recurrence[];
  cards: Card[]; purchases: Purchase[]; goals: Goal[]; moves: Move[];
};
