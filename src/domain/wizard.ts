// Guia de primeiro acesso: os passos e o resumo do que foi configurado.
// Mudou uma tela? Confira se o passo dela aqui e em src/views/wizard.tsx precisa mudar.
import { monthIndex } from "./format";
import { limitFor } from "./limits";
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

/** Entradas do mês atual lançadas pela própria pessoa. */
export function myIncome(data: AppData) {
  const now = monthIndex(data.today);
  return data.entries.filter((e) => e.type === "in" && e.userId === data.me && e.month === now);
}

export const wizardSummary = (data: AppData) => ({
  limitPct: limitFor(data.limitPct, data.limitChanges, monthIndex(data.today)),
  essentials: data.categories.filter((c) => c.type === "out" && c.essential).length,
  cards: data.cards.length,
  income: myIncome(data).reduce((sum, e) => sum + e.cents, 0),
  goals: data.goals.length,
});
