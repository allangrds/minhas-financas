import { describe, expect, it } from "vitest";
import { sameName } from "./format";
import {
  cardSchema, categorySchema, entrySchema, goalDueSchema, goalSchema, importFileSchema, limitSchema, loginSchema, moveEditSchema, moveSchema, purchaseSchema,
} from "./forms";

const DEZ_26 = 2026 * 12 + 11;
type Parsed = { success: boolean; data?: unknown; error?: { issues: { path: PropertyKey[]; message: string }[] } };
/** Mensagem do primeiro erro em cada campo, para conferir o que a tela vai mostrar. */
const errors = (r: Parsed) => Object.fromEntries((r.error?.issues ?? []).map((i) => [i.path.join("."), i.message]));

describe("nome repetido", () => {
  it("ignora maiúsculas e espaços nas pontas, mas não acentos", () => {
    expect(sameName("Mercado", "mercado")).toBe(true);
    expect(sameName(" Saúde ", "SAÚDE")).toBe(true);
    expect(sameName("Saude", "Saúde")).toBe(false);
  });
});

describe("entrada ou saída", () => {
  const ok = { name: " Conta de luz ", amount: "180,50", month: "2026-12", mode: "none", repeat: "", categoryId: 3 };
  it("devolve o que a ação espera", () => {
    expect(entrySchema.parse(ok)).toEqual({ name: "Conta de luz", cents: 18050, month: "2026-12", repeat: 1, categoryId: 3 });
  });
  it.each([["", "vazio"], ["0", "zero"], ["0,00", "zero com centavos"], ["-10", "negativo"], ["abc", "texto"], ["9999999999,99", "enorme"]])(
    "recusa valor %j (%s)", (amount) => {
      expect(errors(entrySchema.safeParse({ ...ok, amount }))).toEqual({ amount: "Informe um valor maior que zero." });
    });
  it("aceita centavos e milhar", () => {
    expect(entrySchema.parse({ ...ok, amount: "0,01" }).cents).toBe(1);
    expect(entrySchema.parse({ ...ok, amount: "1.234,56" }).cents).toBe(123456);
  });
  it("recusa nome vazio ou longo demais", () => {
    expect(errors(entrySchema.safeParse({ ...ok, name: "   " }))).toEqual({ name: "Informe o nome (até 80 caracteres)." });
    expect(errors(entrySchema.safeParse({ ...ok, name: "a".repeat(81) }))).toEqual({ name: "Informe o nome (até 80 caracteres)." });
    expect(entrySchema.parse({ ...ok, name: "Pão de açúcar" }).name).toBe("Pão de açúcar");
  });
  it("sem repetição vale um mês; todo mês não tem fim; o número só conta em \"por N meses\"", () => {
    expect(entrySchema.parse({ ...ok, repeat: "abc" }).repeat).toBe(1);
    expect(entrySchema.parse({ ...ok, mode: "forever", repeat: "999" }).repeat).toBeNull();
    expect(entrySchema.parse({ ...ok, mode: "count", repeat: "1" }).repeat).toBe(1);
    expect(entrySchema.parse({ ...ok, mode: "count", repeat: "60" }).repeat).toBe(60);
  });
  it.each(["", "0", "61", "2,5", "-1"])("recusa repetir por %j meses", (repeat) => {
    expect(errors(entrySchema.safeParse({ ...ok, mode: "count", repeat }))).toEqual({ repeat: "Repita por 1 a 60 meses." });
  });
  it("exige mês e categoria", () => {
    expect(errors(entrySchema.safeParse({ ...ok, month: "2026-13" }))).toEqual({ month: "Informe o mês." });
    expect(errors(entrySchema.safeParse({ ...ok, categoryId: undefined }))).toEqual({ categoryId: "Escolha uma categoria." });
  });
  it("mostra o erro de cada campo de uma vez", () => {
    expect(Object.keys(errors(entrySchema.safeParse({ name: "", amount: "", month: "", mode: "count", repeat: "", categoryId: undefined })))).toEqual(["name", "amount", "month", "categoryId", "repeat"]);
  });
});

describe("cartão", () => {
  const cards = [{ id: 1, name: "Nubank" }];
  const ok = { name: "Inter", closeDay: "1", dueDay: "31", initial: "" };
  it("aceita dias de 1 a 31 e valor inicial opcional", () => {
    expect(cardSchema(cards).parse(ok)).toEqual({ name: "Inter", closeDay: 1, dueDay: 31, initial: undefined });
    expect(cardSchema(cards).parse({ ...ok, initial: "250" }).initial).toBe(25000);
  });
  it("recusa dia fora de 1 a 31", () => {
    const days = "Os dias de fechamento e vencimento vão de 1 a 31.";
    expect(errors(cardSchema(cards).safeParse({ ...ok, closeDay: "0", dueDay: "32" }))).toEqual({ closeDay: days, dueDay: days });
    expect(errors(cardSchema(cards).safeParse({ ...ok, closeDay: "" }))).toEqual({ closeDay: days });
  });
  it("recusa valor inicial inválido, mas não vazio", () => {
    expect(errors(cardSchema(cards).safeParse({ ...ok, initial: "0" }))).toEqual({ initial: "Informe um valor maior que zero." });
  });
  it("recusa nome repetido, menos o do próprio cartão", () => {
    expect(errors(cardSchema(cards).safeParse({ ...ok, name: "NUBANK" }))).toEqual({ name: "Já existe um cartão com esse nome." });
    expect(cardSchema(cards, 1).parse({ ...ok, name: "nubank" }).name).toBe("nubank");
  });
});

describe("compra no cartão", () => {
  const ok = { name: "Geladeira", amount: "3.000,00", date: "2028-02-29", installments: "10", categoryId: 2 };
  it("aceita 29/02 em ano bissexto", () => {
    expect(purchaseSchema.parse(ok)).toEqual({ name: "Geladeira", cents: 300000, date: "2028-02-29", installments: 10, categoryId: 2 });
  });
  it("recusa data que não existe", () => {
    for (const date of ["2027-02-29", "2026-04-31", "", "2026-12"]) expect(errors(purchaseSchema.safeParse({ ...ok, date }))).toEqual({ date: "Informe a data da compra." });
  });
  it("parcelas de 1 a 48", () => {
    expect(purchaseSchema.parse({ ...ok, installments: "48" }).installments).toBe(48);
    for (const installments of ["0", "49", "", "1,5"]) expect(errors(purchaseSchema.safeParse({ ...ok, installments }))).toEqual({ installments: "As parcelas vão de 1 a 48." });
  });
  it("exige descrição", () => {
    expect(errors(purchaseSchema.safeParse({ ...ok, name: "" }))).toEqual({ name: "Informe a descrição (até 80 caracteres)." });
  });
});

describe("meta", () => {
  const ok = { name: "Viagem", target: "8.000,00", initial: "", due: "" };
  it("data desejada e valor inicial são opcionais", () => {
    expect(goalSchema(DEZ_26).parse(ok)).toEqual({ name: "Viagem", target: 800000, initial: 0, due: null });
    expect(goalSchema(DEZ_26).parse({ ...ok, initial: "1.000", due: "2027-01" })).toMatchObject({ initial: 100000, due: "2027-01" });
  });
  it("a data desejada vale a partir deste mês, inclusive na virada do ano", () => {
    expect(goalSchema(DEZ_26).parse({ ...ok, due: "2026-12" }).due).toBe("2026-12");
    expect(errors(goalSchema(DEZ_26).safeParse({ ...ok, due: "2026-11" }))).toEqual({ due: "Escolha uma data a partir deste mês." });
    expect(goalDueSchema(DEZ_26).parse({ due: "" })).toEqual({ due: null });
    expect(errors(goalDueSchema(DEZ_26).safeParse({ due: "2025-12" }))).toEqual({ due: "Escolha uma data a partir deste mês." });
  });
  it("ao editar, a data que a meta já tinha pode ficar, mesmo vencida", () => {
    expect(goalSchema(DEZ_26, "2026-03").parse({ ...ok, due: "2026-03" }).due).toBe("2026-03");
    expect(errors(goalSchema(DEZ_26, "2026-03").safeParse({ ...ok, due: "2026-04" }))).toEqual({ due: "Escolha uma data a partir deste mês." });
    expect(goalSchema(DEZ_26, "2026-03").parse({ ...ok, due: "" }).due).toBeNull();
  });
  it("nome até 60 letras e objetivo maior que zero", () => {
    expect(errors(goalSchema(DEZ_26).safeParse({ ...ok, name: "a".repeat(61), target: "0" }))).toEqual({
      name: "Informe o nome (até 60 caracteres).", target: "Informe um valor maior que zero.",
    });
  });
});

describe("aporte ou retirada", () => {
  it("só até o mês atual", () => {
    expect(moveSchema(DEZ_26).parse({ amount: "50", month: "2026-12" })).toEqual({ cents: 5000, month: "2026-12" });
    expect(moveSchema(DEZ_26).parse({ amount: "50", month: "2025-01" }).month).toBe("2025-01");
    expect(errors(moveSchema(DEZ_26).safeParse({ amount: "50", month: "2027-01" }))).toEqual({ month: "Lance apenas até o mês atual." });
    expect(errors(moveSchema(DEZ_26).safeParse({ amount: "", month: "2026-12" }))).toEqual({ amount: "Informe um valor maior que zero." });
  });
});

describe("categoria", () => {
  const existing = ["Moradia", "Saúde"];
  it("recusa vazio, longo demais e repetido", () => {
    expect(categorySchema(existing).parse({ name: " Farmácia " })).toEqual({ name: "Farmácia" });
    expect(errors(categorySchema(existing).safeParse({ name: "" }))).toEqual({ name: "Informe o nome da categoria (até 40 caracteres)." });
    expect(errors(categorySchema(existing).safeParse({ name: "a".repeat(41) }))).toEqual({ name: "Informe o nome da categoria (até 40 caracteres)." });
    expect(errors(categorySchema(existing).safeParse({ name: "moradia" }))).toEqual({ name: "Já existe uma categoria com esse nome." });
    expect(categorySchema(existing).parse({ name: "Saude" }).name).toBe("Saude");
  });
  it("ao renomear, pode manter o próprio nome com outras maiúsculas", () => {
    expect(categorySchema(existing, "Moradia").parse({ name: "moradia" }).name).toBe("moradia");
  });
});

describe("entrar", () => {
  it("exige usuário e senha", () => {
    expect(loginSchema.parse({ username: " Allan ", password: "x" })).toEqual({ username: "allan", password: "x" });
    expect(errors(loginSchema.safeParse({ username: "", password: "" }))).toEqual({ username: "Informe o usuário.", password: "Informe a senha." });
  });
});

describe("limite de gastos", () => {
  it("de 1% a 200%", () => {
    expect(limitSchema.parse("70")).toBe(70);
    for (const v of ["0", "201", "", "abc", "7,5"]) expect(limitSchema.safeParse(v).success).toBe(false);
  });
});

describe("arquivo de importação", () => {
  it("só .json de até 900 KB e não vazio", () => {
    expect(importFileSchema.safeParse({ name: "gastos.JSON", size: 900_000 }).success).toBe(true);
    expect(errors(importFileSchema.safeParse({ name: "gastos.json", size: 900_001 }))).toEqual({ size: "O arquivo é grande demais (máximo 900 KB)." });
    expect(errors(importFileSchema.safeParse({ name: "gastos.json", size: 0 }))).toEqual({ size: "O arquivo está vazio." });
    expect(errors(importFileSchema.safeParse({ name: "gastos.csv", size: 10 }))).toEqual({ name: "Escolha um arquivo .json." });
  });
});

describe("editar aporte ou retirada", () => {
  it("leva o tipo junto e valida como o lançamento novo", () => {
    expect(moveEditSchema(DEZ_26).parse({ amount: "50", month: "2026-12", withdraw: true })).toEqual({ cents: 5000, month: "2026-12", withdraw: true });
    expect(errors(moveEditSchema(DEZ_26).safeParse({ amount: "0", month: "2027-01", withdraw: false }))).toEqual({
      amount: "Informe um valor maior que zero.", month: "Lance apenas até o mês atual.",
    });
  });
});

