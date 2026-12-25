import { requireUser } from "@/auth/session";
import { ViewProvider } from "@/components/shell";
import { getDb } from "@/db";
import { monthIndex } from "@/domain/format";
import { loadData } from "@/server/ops";
import { todayIso } from "@/server/today";
import { Wizard } from "@/views/wizard";

// Abre também para quem já concluiu, para permitir rever.
export default async function Page() {
  const me = await requireUser();
  const data = loadData(getDb(), me.id, todayIso());
  return (
    <ViewProvider now={monthIndex(data.today)}>
      <Wizard data={data} />
    </ViewProvider>
  );
}
