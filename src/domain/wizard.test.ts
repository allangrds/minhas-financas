import { describe, expect, it } from "vitest";
import { monthIndex } from "./format";
import type { AppData } from "./types";
import { myIncome, STEPS, wizardSummary } from "./wizard";

const month = monthIndex("2026-12");
const empty: AppData = {
  today: "2026-12-25", me: 1, limitPct: 70, limitChanges: [],
  users: [{ id: 1, name: "Eu" }, { id: 2, name: "Outra" }],
  categories: [], entries: [], recurring: [], cards: [], purchases: [], goals: [], moves: [],
};
const income = (id: number, cents: number, userId: number, over: Partial<AppData["entries"][number]> = {}) =>
  ({ id, type: "in" as const, name: "Salário", cents, month, categoryId: 1, userId, ...over });

describe("wizard", () => {
  it("tem os passos nesta ordem", () => {
    expect(STEPS.map((s) => s.id)).toEqual(["boas-vindas", "limite", "categorias", "cartoes", "renda", "meta", "resumo"]);
  });
  it("resumo de uma casa vazia", () => {
    expect(wizardSummary(empty)).toEqual({ limitPct: 70, essentials: 0, cards: 0, income: 0, goals: 0 });
  });
  it("resume o que foi configurado, com a renda só da própria pessoa no mês atual", () => {
    expect(wizardSummary({
      ...empty,
      limitChanges: [{ month, pct: 55 }],
      categories: [
        { id: 1, type: "out", name: "Moradia", essential: true },
        { id: 2, type: "out", name: "Lazer", essential: false },
      ],
      cards: [{ id: 1, name: "Nu", closeDay: 28, dueDay: 5 }],
      entries: [income(1, 500, 1), income(2, 250, 1), income(3, 900, 2), income(4, 100, 1, { month: month + 1 }), income(5, 70, 1, { type: "out" })],
      goals: [{ id: 1, name: "Viagem", target: 1000, initial: 0, start: month, due: null }],
    })).toEqual({ limitPct: 55, essentials: 1, cards: 1, income: 750, goals: 1 });
  });
  it("conta a renda recorrente do mês, com chave que não colide com a de um lançamento solto", () => {
    const data: AppData = {
      ...empty,
      entries: [income(1, 500, 1)],
      recurring: [
        { id: 1, type: "in", userId: 1, start: month - 3, end: null, changes: [{ month: month - 3, name: "Salário fixo", cents: 900, categoryId: 1 }], exceptions: [] },
        { id: 2, type: "in", userId: 2, start: month, end: null, changes: [{ month, name: "De outra pessoa", cents: 70, categoryId: 1 }], exceptions: [] },
      ],
    };
    expect(myIncome(data).map((x) => [x.id, x.name, x.cents])).toEqual([[1, "Salário", 500], [-1, "Salário fixo", 900]]);
    expect(wizardSummary(data).income).toBe(1400);
  });
});
