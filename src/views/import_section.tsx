"use client";

import { useState } from "react";
import { useView } from "@/components/shell";
import { btn, ErrorText, Notice, useAction } from "@/components/ui";
import { importFileSchema } from "@/domain/forms";
import { monthIndex, plural } from "@/domain/format";
import type { AppData } from "@/domain/types";
import { importExpenses, undoImport } from "@/server/actions";
import type { ImportReport } from "@/server/ops";
import { must } from "@/domain/must";

export function ImportSection({ data }: { data: AppData }) {
  const { setMonth } = useView();
  const [report, setReport] = useState<ImportReport | null>(null);
  const [undone, setUndone] = useState(false);
  const { pending, error, setError, run } = useAction();
  const month = data.today.slice(0, 7);
  const example = JSON.stringify([
    { nome: "Conta de luz", valor: 180.5, mes: month, categoria: "Moradia" },
    { nome: "Ração", valor: 95, data: `${month}-08`, categoria: "Pets" },
    { nome: "Geladeira", valor: 3000, data: `${month}-10`, categoria: "Casa", cartao: data.cards[0]?.name ?? "Nome do cartão", parcelas: 10 },
  ], null, 2);

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const check = importFileSchema.safeParse({ name: file.name, size: file.size });
    if (!check.success) { input.value = ""; setReport(null); setError(check.error.issues[0].message); return; }
    const text = await file.text();
    input.value = "";
    setReport(null); setUndone(false);
    run(() => importExpenses(text), (result) => {
      setReport(result);
      if (result.month) setMonth(monthIndex(result.month));
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted">Escolha um arquivo .json com os gastos. Categorias que ainda não existem são criadas automaticamente.</p>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">
        Escolher arquivo
        <input type="file" accept=".json,application/json" onChange={(e) => void pick(e)} disabled={pending}
          className="rounded-xl border border-dashed border-line-strong bg-surface/60 p-3 text-sm font-normal file:mr-3 file:min-h-10 file:rounded-lg file:border-0 file:bg-brand file:px-3 file:font-semibold file:text-brand-ink" />
      </label>
      <details>
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand">Ver o formato do arquivo</summary>
        <pre className="overflow-x-auto rounded-xl bg-surface-2/80 p-3 text-[13px]">{example}</pre>
        <p className="mt-2 text-[13px] text-muted">Obrigatórios: nome, valor e mes (AAAA-MM) ou data (AAAA-MM-DD). Sem categoria, o gasto entra em “Outros”. Os gastos ficam no nome de quem importa. Para compra no cartão, informe cartao (já cadastrado), data e, se quiser, parcelas.</p>
      </details>
      <div aria-live="polite" className="flex flex-col gap-3">
        <ErrorText>{error}</ErrorText>
        {undone && <Notice>Importação desfeita.</Notice>}
        {report && !undone && (
          <Notice tone={report.errors.length ? "bad" : "ok"}>
            <strong>{plural(report.count, "gasto importado", "gastos importados")}{report.errors.length ? `, ${report.errors.length} com problema` : ""}</strong>
            {report.createdCategories.length > 0 && <div>Categorias criadas: {report.createdCategories.join(", ")}</div>}
            {report.errors.slice(0, 8).map((line) => <div key={line}>{line}</div>)}
            {report.errors.length > 8 && <div>… e mais {report.errors.length - 8}</div>}
            {report.importId && (
              <button type="button" className={`${btn.base} mt-3`} disabled={pending} onClick={() => run(() => undoImport(must(report.importId)), () => setUndone(true))}>Desfazer importação</button>
            )}
          </Notice>
        )}
      </div>
    </div>
  );
}
