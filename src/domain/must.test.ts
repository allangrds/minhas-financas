import { describe, expect, it } from "vitest";
import { must } from "./must";

describe("must: valor que precisa existir", () => {
  it("devolve o próprio valor, inclusive zero, vazio e falso", () => {
    const item = { id: 1 };
    expect(must(item)).toBe(item);
    expect(must(0)).toBe(0);
    expect(must("")).toBe("");
    expect(must(false)).toBe(false);
  });
  it("falha com a mensagem dada quando é nulo ou indefinido", () => {
    expect(() => must(null, "sem meta")).toThrow("sem meta");
    expect(() => must(undefined)).toThrow("Valor ausente.");
  });
});
