import { eq, lt } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { getDb } from "@/db";
import { sessions, users } from "@/db/schema";

const COOKIE = "financas_session";
const DAYS = 30;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(userId: number) {
  const db = getDb();
  const token = randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + DAYS * 86_400_000;
  db.delete(sessions).where(lt(sessions.expiresAt, Date.now())).run();
  db.insert(sessions).values({ tokenHash: hash(token), userId, expiresAt }).run();
  // sem "secure": o app é acessado por HTTP na rede de casa
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: DAYS * 86_400 });
}

export const currentUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const row = getDb()
    .select({ id: users.id, name: users.name, onboarded: users.onboarded, toured: users.toured, expiresAt: sessions.expiresAt })
    .from(sessions).innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.tokenHash, hash(token))).get();
  return row && row.expiresAt > Date.now() ? { id: row.id, name: row.name, onboarded: row.onboarded, toured: row.toured } : null;
});

export async function requireUser() {
  return (await currentUser()) ?? redirect("/login");
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) getDb().delete(sessions).where(eq(sessions.tokenHash, hash(token))).run();
  jar.delete(COOKIE);
}
