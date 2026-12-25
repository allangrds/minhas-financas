import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const id = () => integer("id").primaryKey({ autoIncrement: true });
const userRef = () => integer("user_id").notNull().references(() => users.id);
const categoryRef = () => integer("category_id").notNull().references(() => categories.id);

export const users = sqliteTable("users", {
  id: id(),
  username: text("username").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  /** já passou pelo guia de primeiro acesso (concluiu ou pulou) */
  onboarded: integer("onboarded", { mode: "boolean" }).notNull().default(false),
  /** o tour das telas já apareceu para a pessoa */
  toured: integer("toured", { mode: "boolean" }).notNull().default(false),
});

export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer("expires_at").notNull(),
});

export const categories = sqliteTable("categories", {
  id: id(),
  type: text("type", { enum: ["in", "out"] }).notNull(),
  name: text("name").notNull(),
  /** só para saídas: entra na conta de gastos essenciais da home */
  essential: integer("essential", { mode: "boolean" }).notNull().default(false),
}, (t) => [uniqueIndex("categories_type_name").on(t.type, t.name)]);

// Valores em centavos; meses no formato AAAA-MM.
export const entries = sqliteTable("entries", {
  id: id(),
  type: text("type", { enum: ["in", "out"] }).notNull(),
  name: text("name").notNull(),
  cents: integer("cents").notNull(),
  month: text("month").notNull(),
  categoryId: categoryRef(),
  userId: userRef(),
}, (t) => [index("entries_month").on(t.month)]);

export const cards = sqliteTable("cards", {
  id: id(),
  name: text("name").notNull().unique(),
  closeDay: integer("close_day").notNull(),
  dueDay: integer("due_day").notNull(),
});

export const purchases = sqliteTable("purchases", {
  id: id(),
  cardId: integer("card_id").notNull().references(() => cards.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  cents: integer("cents").notNull(),
  installments: integer("installments").notNull(),
  date: text("date").notNull(),
  categoryId: categoryRef(),
  userId: userRef(),
});

export const goals = sqliteTable("goals", {
  id: id(),
  name: text("name").notNull(),
  target: integer("target").notNull(),
  initial: integer("initial").notNull().default(0),
  start: text("start").notNull(),
  due: text("due"),
});

export const goalMoves = sqliteTable("goal_moves", {
  id: id(),
  goalId: integer("goal_id").notNull().references(() => goals.id, { onDelete: "cascade" }),
  month: text("month").notNull(),
  cents: integer("cents").notNull(),
  userId: userRef(),
});

/** Uma única linha (id = 1): o percentual de limite vale para o casal. */
export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(),
  limitPct: integer("limit_pct").notNull(),
});

/** Mudanças do percentual de limite: vale do mês (aaaa-mm) em diante. Antes da primeira, vale `settings.limitPct`. */
export const limitChanges = sqliteTable("limit_changes", {
  month: text("month").primaryKey(),
  pct: integer("pct").notNull(),
});

export const imports = sqliteTable("imports", {
  id: id(),
  userId: userRef(),
  payload: text("payload").notNull(),
  undone: integer("undone").notNull().default(0),
});
