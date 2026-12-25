import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TOUR, tourSteps } from "./tour";

const all = { people: 2, cards: 1 };
const targets = (casa: { people: number; cards: number }) => tourSteps(casa).map((s) => s.target);

describe("tour das telas", () => {
  it("passa pelas seis abas, em ordem e sem voltar a uma que já passou", () => {
    const routes = tourSteps(all).map((s) => s.route).filter((r, i, list) => r !== list[i - 1]);
    expect(routes).toEqual(["/", "/entradas", "/saidas", "/categorias", "/cartoes", "/metas"]);
  });
  it("não repete alvo e termina no botão de ajuda", () => {
    expect(new Set(targets(all)).size).toBe(TOUR.length);
    expect(targets(all).at(-1)).toBe("ajuda");
  });
  it("com uma pessoa só não fala do filtro, e sem cartão não fala da fatura", () => {
    expect(targets({ people: 1, cards: 1 })).not.toContain("pessoa");
    expect(targets({ people: 2, cards: 0 })).not.toContain("fatura");
    expect(tourSteps({ people: 1, cards: 0 })).toHaveLength(TOUR.length - 2);
  });
  it("todo alvo existe como data-tour em alguma tela", () => {
    const code = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"))
      .map((f) => readFileSync(path.join("src", f), "utf8")).join("\n");
    const marked = new Set([...code.matchAll(/data-tour=(\{[^}]*\}|"[^"]*")/g)].flatMap((m) => [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1])));
    expect(TOUR.map((s) => s.target).filter((t) => !marked.has(t))).toEqual([]);
  });
});
