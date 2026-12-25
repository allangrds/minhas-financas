import { redirect } from "next/navigation";
import { requireUser } from "@/auth/session";
import { getDb } from "@/db";
import { cards, users } from "@/db/schema";
import { monthIndex } from "@/domain/format";
import { todayIso } from "@/server/today";
import { Shell } from "@/components/shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  if (!me.onboarded) redirect("/guia");
  const people = getDb().select({ id: users.id, name: users.name }).from(users).orderBy(users.id).all();
  return (
    <Shell me={me} people={people} now={monthIndex(todayIso())} cards={getDb().select().from(cards).all().length} autoTour={!me.toured}>
      {children}
    </Shell>
  );
}
