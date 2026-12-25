import { describe, expect, it } from "vitest";
import { monthIndex } from "./format";
import { horizon, occurrences, valuesAt } from "./recurring";
import { allItems, categoryUsage } from "./stats";
import type { AppData, Recurrence } from "./types";

const m = (s: string) => monthIndex(s);
const rent = (cents: number, month: string, categoryId = 1) => ({ month: m(month), name: "Aluguel", cents, categoryId });
const series = (over: Partial<Recurrence> = {}): Recurrence =>
  ({ id: 7, type: "out", userId: 2, start: m("2026-11"), end: null, changes: [rent(1000, "2026-11")], exceptions: [], ...over });
const cents = (r: Recurrence, months: string[]) => months.map((x) => valuesAt(r, m(x))?.cents ?? null);

describe("conta recorrente", () => {
  it("não existe antes do início e não tem fim", () => {
    expect(cents(series(), ["2026-10", "2026-11", "2026-12", "2027-01", "2040-05"])).toEqual([null, 1000, 1000, 1000, 1000]);
  });
  it("com fim, o último mês ainda conta", () => {
    expect(cents(series({ end: m("2027-01") }), ["2027-01", "2027-02"])).toEqual([1000, null]);
  });
  it("cada reajuste vale do mês dele em diante, sem mexer no passado", () => {
    // fora de ordem: a ordem em que vêm do banco não importa
    const r = series({ changes: [rent(3000, "2027-06"), rent(1000, "2026-11"), rent(2000, "2027-01")] });
    expect(cents(r, ["2026-12", "2027-01", "2027-05", "2027-06", "2028-01"])).toEqual([1000, 2000, 2000, 3000, 3000]);
  });
  it("o ajuste de um mês só não afeta os vizinhos; mês excluído não aparece", () => {
    const r = series({ exceptions: [{ month: m("2026-12"), value: { name: "Aluguel + multa", cents: 1500, categoryId: 2 } }, { month: m("2027-01"), value: null }] });
    expect(cents(r, ["2026-11", "2026-12", "2027-01", "2027-02"])).toEqual([1000, 1500, null, 1000]);
    expect(valuesAt(r, m("2026-12"))).toEqual({ name: "Aluguel + multa", cents: 1500, categoryId: 2 });
  });
  it("vira um item por mês até o limite pedido, com o responsável e o tipo da série", () => {
    expect(occurrences([series()], m("2027-01"))).toEqual(["2026-11", "2026-12", "2027-01"].map((x) =>
      ({ type: "out", name: "Aluguel", cents: 1000, month: m(x), categoryId: 1, userId: 2, recurrenceId: 7 })));
    expect(occurrences([series({ end: m("2026-11") })], m("2027-01"))).toHaveLength(1);
    expect(occurrences([series()], m("2026-10"))).toEqual([]);
    expect(occurrences([], m("2027-01"))).toEqual([]);
  });
  it("o limite é dezembro do ano atual mais 15, o alcance do seletor de mês", () => {
    expect(horizon("2026-01-01")).toBe(m("2041-12"));
    expect(horizon("2026-12-31")).toBe(m("2041-12"));
  });
  it("entra nos itens do mês junto com os lançamentos soltos", () => {
    const data = {
      today: "2026-12-25", cards: [], purchases: [], recurring: [series({ end: m("2026-12") })],
      entries: [{ id: 1, type: "out", name: "Luz", cents: 5, month: m("2026-12"), categoryId: 1, userId: 1 }],
    } as unknown as AppData;
    expect(allItems(data).map((x) => [x.name, x.month, x.entryId, x.recurrenceId])).toEqual([
      ["Luz", m("2026-12"), 1, undefined], ["Aluguel", m("2026-11"), undefined, 7], ["Aluguel", m("2026-12"), undefined, 7],
    ]);
  });
  it("conta uma vez por categoria que usa, mesmo só em um reajuste ou mês", () => {
    const r = series({ changes: [rent(1000, "2026-11"), rent(2000, "2027-01")], exceptions: [{ month: m("2026-12"), value: { name: "x", cents: 1, categoryId: 3 } }, { month: m("2027-02"), value: null }] });
    const usage = categoryUsage({ entries: [], purchases: [], recurring: [r] });
    expect([...usage]).toEqual([[1, 1], [3, 1]]);
  });
});
