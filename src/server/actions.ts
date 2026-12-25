"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { verifyPassword } from "@/auth/password";
import * as limit from "@/auth/ratelimit";
import { createSession, destroySession, requireUser } from "@/auth/session";
import { getDb, type Db } from "@/db";
import { users } from "@/db/schema";
import { todayIso } from "./today";
import * as ops from "./ops";

export type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

// Toda ação confere a sessão: Server Actions podem ser chamadas direto por POST.
async function run<T>(fn: (db: Db, userId: number) => T): Promise<Result<T>> {
  const user = await requireUser();
  try {
    const data = fn(getDb(), user.id);
    revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (error) {
    if (error instanceof ops.Invalid) return { ok: false, error: error.message };
    console.error(error);
    return { ok: false, error: "Não foi possível salvar. Tente de novo." };
  }
}

const nowMonth = () => todayIso().slice(0, 7);
type Args<F> = F extends (db: Db, a: infer A, ...rest: never[]) => unknown ? A : never;
// quem registra é o responsável: o usuário vem da sessão, nunca da tela
type NoUser<F> = Omit<Args<F>, "userId">;

export const finishOnboarding = async () => run((db, userId) => ops.finishOnboarding(db, userId));
export const finishTour = async () => run((db, userId) => ops.finishTour(db, userId));
export const addEntry = async (i: NoUser<typeof ops.addEntry>) => run((db, userId) => ops.addEntry(db, { ...i, userId }));
export const deleteEntry = async (id: number) => run((db) => ops.deleteEntry(db, id));
// o terceiro argumento das edições (o segundo é o id)
type Edit<F> = F extends (db: Db, id: number, a: infer A, ...rest: never[]) => unknown ? A : never;
export const updateEntry = async (id: number, i: Edit<typeof ops.updateEntry>) => run((db) => ops.updateEntry(db, id, i));
export const makeRecurring = async (id: number, i: Edit<typeof ops.makeRecurring>) => run((db) => ops.makeRecurring(db, id, i));
export const updateOccurrence = async (target: ops.Occurrence, i: Parameters<typeof ops.updateOccurrence>[2], scope: ops.Scope) =>
  run((db) => ops.updateOccurrence(db, target, i, scope));
export const deleteOccurrence = async (target: ops.Occurrence, scope: ops.Scope) => run((db) => ops.deleteOccurrence(db, target, scope));
export const addCategory = async (type: "in" | "out", name: string) => run((db) => ops.addCategory(db, type, name));
export const setCategoryEssential = async (id: number, essential: boolean) => run((db) => ops.setCategoryEssential(db, id, essential));
export const renameCategory = async (id: number, name: string) => run((db) => ops.renameCategory(db, id, name));
export const deleteCategory = async (id: number) => run((db) => ops.deleteCategory(db, id));
export const saveCard = async (i: Omit<Args<typeof ops.saveCard>, "initial"> & { initial?: { cents: number; month: string } }) =>
  run((db, userId) => ops.saveCard(db, { ...i, initial: i.initial && { ...i.initial, userId } }));
export const deleteCard = async (id: number) => run((db) => ops.deleteCard(db, id));
export const addPurchase = async (i: NoUser<typeof ops.addPurchase>) => run((db, userId) => ops.addPurchase(db, { ...i, userId }));
export const deletePurchase = async (id: number) => run((db) => ops.deletePurchase(db, id));
export const updatePurchase = async (id: number, i: Edit<typeof ops.updatePurchase>) => run((db) => ops.updatePurchase(db, id, i));
export const addGoal = async (i: Args<typeof ops.addGoal>) => run((db) => ops.addGoal(db, i, nowMonth()));
export const setGoalDue = async (id: number, due: string | null) => run((db) => ops.setGoalDue(db, id, due));
export const deleteGoal = async (id: number) => run((db) => ops.deleteGoal(db, id));
export const updateGoal = async (id: number, i: Edit<typeof ops.updateGoal>) => run((db) => ops.updateGoal(db, id, i, nowMonth()));
export const clearGoalInitial = async (id: number) => run((db) => ops.clearGoalInitial(db, id));
export const addMove = async (i: NoUser<typeof ops.addMove>) => run((db, userId) => ops.addMove(db, { ...i, userId }, nowMonth()));
export const deleteMove = async (id: number) => run((db) => ops.deleteMove(db, id));
export const updateMove = async (id: number, i: Edit<typeof ops.updateMove>) => run((db) => ops.updateMove(db, id, i, nowMonth()));
export const setLimitPct = async (pct: number, month: string) => run((db) => ops.setLimitPct(db, pct, month, nowMonth()));
export const importExpenses = async (raw: string) => run((db, userId) => ops.importExpenses(db, raw, userId));
export const undoImport = async (id: number) => run((db) => ops.undoImport(db, id));

/** Campo de texto do formulário; arquivo ou ausente contam como vazio. */
const formText = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

export async function login(_prev: string | null, form: FormData): Promise<string | null> {
  const username = formText(form, "username").trim().toLowerCase().slice(0, 40);
  const password = formText(form, "password").slice(0, 200);
  if (limit.blocked(username)) return "Muitas tentativas. Espere 15 minutos e tente de novo.";
  const user = getDb().select().from(users).where(eq(users.username, username)).get();
  // o hash falso mantém o tempo de resposta parecido quando o usuário não existe
  const ok = await verifyPassword(password, user?.passwordHash ?? `${"0".repeat(32)}:${"0".repeat(128)}`);
  if (!user || !ok) {
    limit.failed(username);
    return "Usuário ou senha incorretos.";
  }
  limit.succeeded(username);
  await createSession(user.id);
  redirect("/");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}
