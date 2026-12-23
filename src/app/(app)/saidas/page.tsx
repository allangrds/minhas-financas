import { requireUser } from "@/auth/session";
import { getDb } from "@/db";
import { loadData } from "@/server/ops";
import { todayIso } from "@/server/today";
import { Entries } from "@/views/entries";

export default async function Page() {
  const me = await requireUser();
  const data = loadData(getDb(), me.id, todayIso());
  return <Entries data={data} type="out" />;
}
