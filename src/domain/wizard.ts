// Guia de primeiro acesso: os passos e o resumo do que foi configurado.
// Mudou uma tela? Confira se o passo dela aqui e em src/views/wizard.tsx precisa mudar.
import { monthIndex } from "./format";
import { limitFor } from "./limits";
import { must } from "./must";
import { allItems } from "./stats";
import type { AppData } from "./types";

export const STEPS = [
  { id: "boas-vindas", title: "Boas-vindas" },
  { id: "limite", title: "Limite de gastos" },
  { id: "categorias", title: "Categorias" },
  { id: "cartoes", title: "Cartões de crédito" },
  { id: "renda", title: "Renda" },
  { id: "meta", title: "Metas" },
  { id: "resumo", title: "Tudo pronto" },
] as const;

/** Entradas do mês atual da própria pessoa, soltas ou recorrentes. `id` negativo é de uma recorrente. */
export function myIncome(data: AppData) {
  const now = monthIndex(data.today);
  return allItems(data)
    .filter((x) => x.type === "in" && x.userId === data.me && x.month === now)
    .map((x) => ({ id: x.entryId ?? -must(x.recurrenceId), name: x.name, cents: x.cents }));
}

export const wizardSummary = (data: AppData) => ({
  limitPct: limitFor(data.limitPct, data.limitChanges, monthIndex(data.today)),
  essentials: data.categories.filter((c) => c.type === "out" && c.essential).length,
  cards: data.cards.length,
  income: myIncome(data).reduce((sum, e) => sum + e.cents, 0),
  goals: data.goals.length,
});
