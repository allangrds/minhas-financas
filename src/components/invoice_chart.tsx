"use client";

import { longMonth, money, shortMonth } from "@/domain/format";
import { percent, type invoiceRows } from "@/domain/stats";
import { LineChart } from "./line_chart";
import { useView } from "./shell";
import { TableToggle, tableCls } from "./ui";

/** Fatura x limite x receita, com os percentuais mês a mês. */
export function InvoiceChart({ rows, avgNote }: { rows: ReturnType<typeof invoiceRows>; avgNote?: boolean }) {
  const { month, setMonth } = useView();
  // meses anteriores ao primeiro dado ficam em branco, em vez de zeros
  const from = rows.findIndex((r) => r.value || r.income);
  const cut = (values: number[]) => values.map((v, i) => (from >= 0 && i >= from ? v : null));
  return (
    <>
      <LineChart
        labels={rows.map((r) => shortMonth(r.month))}
        height={240} minWidth={700}
        selected={rows.findIndex((r) => r.month === month)}
        onSelect={(i) => setMonth(rows[i].month)}
        describe={(i) => `${longMonth(rows[i].month)}: fatura ${money(rows[i].value)}, ${percent(rows[i].value, rows[i].income)} da receita, ${percent(rows[i].value, rows[i].limit)} do limite`}
        series={[
          { label: "Fatura", color: "var(--color-out)", values: cut(rows.map((r) => r.value)), dots: true, pointLabels: true },
          { label: "Limite de gastos", color: "var(--color-ink)", dash: "7 5", values: cut(rows.map((r) => r.limit)) },
          { label: "Receita", color: "var(--color-in)", values: cut(rows.map((r) => r.income)) },
        ]}
      />
      <TableToggle label="Tabela de faturas">
        <table className={tableCls}>
          <thead><tr><th scope="col">Mês</th><th scope="col">Fatura</th><th scope="col">Receita</th><th scope="col">% da receita</th><th scope="col">% do limite</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const over = r.limit > 0 && r.value > r.limit;
              return (
                <tr key={r.month}>
                  <th scope="row">{shortMonth(r.month)}</th>
                  <td>{money(r.value)}</td>
                  <td>{r.income ? money(r.income) + (r.estimated ? " *" : "") : "—"}</td>
                  <td>{percent(r.value, r.income)}</td>
                  <td className={over ? "font-semibold text-neg" : ""}>{over ? "▲ " : ""}{percent(r.value, r.limit)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableToggle>
      {avgNote !== false && rows.some((r) => r.estimated) && (
        <p className="text-[13px] text-muted">* Receita estimada pela média dos últimos 3 meses, porque ainda não há entradas lançadas no mês.</p>
      )}
    </>
  );
}
