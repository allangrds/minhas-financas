export type Kind = "in" | "out";
export type User = { id: number; name: string };
export type Category = { id: number; type: Kind; name: string; essential: boolean };
export type Entry = { id: number; type: Kind; name: string; cents: number; month: number; categoryId: number; userId: number; effective: boolean };
export type Card = { id: number; name: string; closeDay: number; dueDay: number };
export type Purchase = { id: number; cardId: number; name: string; cents: number; installments: number; date: string; categoryId: number; userId: number };
export type Goal = { id: number; name: string; target: number; initial: number; start: number; due: number | null };
export type Move = { id: number; goalId: number; month: number; cents: number; userId: number };

/** Um valor que cai em um mês: lançamento direto ou parcela de cartão. */
export type Item = {
  type: Kind; name: string; cents: number; month: number; categoryId: number; userId: number;
  /** só nas saídas lançadas direto; parcela de cartão não tem (a compra já aconteceu) */
  effective?: boolean;
  entryId?: number; purchaseId?: number; cardId?: number; installment?: number; installments?: number;
};

export type AppData = {
  today: string; me: number; limitPct: number;
  users: User[]; categories: Category[]; entries: Entry[];
  cards: Card[]; purchases: Purchase[]; goals: Goal[]; moves: Move[];
};
