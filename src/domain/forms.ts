// Validação dos formulários. Recebe o que a tela digita (texto) e devolve o que as ações esperam.
// As mensagens são as mesmas do servidor (src/server/ops.ts), que continua validando de novo antes de gravar.
import { z } from "zod";
import { isDate, isMonth, monthIndex, parseMoney, sameName } from "./format";

const MONEY = "Informe um valor maior que zero.";

const text = (what: string, max: number) => {
  const message = `Informe ${what} (até ${max} caracteres).`;
  return z.string().trim().min(1, message).max(max, message);
};

const money = z.string().transform((v, ctx) => {
  const cents = parseMoney(v);
  if (cents === null) { ctx.addIssue({ code: "custom", message: MONEY }); return z.NEVER; }
  return cents;
});

/** Vazio é permitido e vira `fallback`; qualquer outra coisa precisa ser um valor válido. */
const optionalMoney = <T,>(fallback: T) => z.string().transform((v, ctx): number | T => {
  if (!v.trim()) return fallback;
  const cents = parseMoney(v);
  if (cents === null) { ctx.addIssue({ code: "custom", message: MONEY }); return z.NEVER; }
  return cents;
});

const whole = (min: number, max: number, message: string) => z.string().transform((v, ctx) => {
  const t = v.trim();
  const n = Number(t);
  if (!/^\d+$/.test(t) || n < min || n > max) { ctx.addIssue({ code: "custom", message }); return z.NEVER; }
  return n;
});

const month = z.string().refine(isMonth, "Informe o mês.");
const categoryId = z.number({ error: "Escolha uma categoria." }).int("Escolha uma categoria.").positive("Escolha uma categoria.");

/** Mês opcional ("" vira null) que não pode ficar antes de `now`, salvo se for `keep` (a data que a meta já tinha). */
const dueFrom = (now: number, keep?: string | null) => z.string().transform((v, ctx) => {
  if (!v) return null;
  if (v === keep) return v;
  if (!isMonth(v) || monthIndex(v) < now) { ctx.addIssue({ code: "custom", message: "Escolha uma data a partir deste mês." }); return z.NEVER; }
  return v;
});

const times = whole(1, 60, "Repita por 1 a 60 meses.");

export const entrySchema = z.object({
  name: text("o nome", 80),
  amount: money,
  month,
  mode: z.enum(["none", "forever", "count"]),
  repeat: z.string(),
  categoryId,
}).superRefine(({ mode, repeat }, ctx) => {
  if (mode !== "count") return;
  const parsed = times.safeParse(repeat);
  if (!parsed.success) ctx.addIssue({ code: "custom", path: ["repeat"], message: parsed.error.issues[0].message });
  // confere mesmo com erro em outro campo, para a tela mostrar todos de uma vez
}, { when: () => true }).transform(({ amount, mode, repeat, ...rest }) => ({
  ...rest,
  cents: amount,
  /** quantos meses; null = sem fim */
  repeat: mode === "forever" ? null : mode === "count" ? Number(repeat.trim()) : 1,
}));

const DAYS = "Os dias de fechamento e vencimento vão de 1 a 31.";
export const cardSchema = (cards: { id: number; name: string }[], self?: number) => z.object({
  name: text("o nome do cartão", 40).refine((n) => !cards.some((c) => c.id !== self && sameName(c.name, n)), "Já existe um cartão com esse nome."),
  closeDay: whole(1, 31, DAYS),
  dueDay: whole(1, 31, DAYS),
  initial: optionalMoney(undefined),
});

export const purchaseSchema = z.object({
  name: text("a descrição", 80),
  amount: money,
  date: z.string().refine(isDate, "Informe a data da compra."),
  installments: whole(1, 48, "As parcelas vão de 1 a 48."),
  categoryId,
}).transform(({ amount, ...rest }) => ({ ...rest, cents: amount }));

/** `currentDue` é a data da meta ao editar: ela pode ficar mesmo se já passou. */
export const goalSchema = (now: number, currentDue?: string | null) => z.object({
  name: text("o nome", 60),
  target: money,
  initial: optionalMoney(0),
  due: dueFrom(now, currentDue),
});

export const goalDueSchema = (now: number) => z.object({ due: dueFrom(now) });

export const moveSchema = (now: number) => z.object({
  amount: money,
  month: month.refine((v) => monthIndex(v) <= now, "Lance apenas até o mês atual."),
}).transform(({ amount, ...rest }) => ({ ...rest, cents: amount }));

export const moveEditSchema = (now: number) => z.object({
  amount: money,
  month: month.refine((v) => monthIndex(v) <= now, "Lance apenas até o mês atual."),
  withdraw: z.boolean(),
}).transform(({ amount, ...rest }) => ({ ...rest, cents: amount }));

/** `current` é o nome atual, ao renomear: mudar só as maiúsculas não conta como repetido. */
export const categorySchema = (existing: string[], current?: string) => z.object({
  name: text("o nome da categoria", 40).refine(
    (n) => !existing.some((e) => !(current !== undefined && sameName(e, current)) && sameName(e, n)),
    "Já existe uma categoria com esse nome.",
  ),
});

export const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, "Informe o usuário.").max(40, "Informe o usuário."),
  password: z.string().min(1, "Informe a senha.").max(200, "Senha longa demais."),
});

export const limitSchema = whole(1, 200, "O limite vai de 1% a 200%.");

export const importFileSchema = z.object({
  name: z.string().refine((n) => /\.json$/i.test(n), "Escolha um arquivo .json."),
  size: z.number().refine((s) => s > 0, "O arquivo está vazio.").refine((s) => s <= 900_000, "O arquivo é grande demais (máximo 900 KB)."),
});
