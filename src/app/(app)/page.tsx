import { requireUser } from "@/auth/session";
import { getDb } from "@/db";
import { homeView } from "@/domain/stats";
import { loadData } from "@/server/ops";
import { todayIso } from "@/server/today";
import { Overview } from "@/views/overview";

export default async function Page({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const me = await requireUser();
  const data = loadData(getDb(), me.id, todayIso());
  return <Overview data={data} view={homeView((await searchParams).visao)} />;
}
