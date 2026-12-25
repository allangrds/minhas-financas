"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { InvoiceChart } from "@/components/invoice_chart";
import { LimitControl, useLimit } from "@/components/limit_control";
import { LineChart } from "@/components/line_chart";
import { useView } from "@/components/shell";
import { Bar, btn, cx, ItemRow, Notice, numCls, PanelHead, panelCls, Rank, Segmented, subCls, tableCls, TableToggle } from "@/components/ui";
import { longMonth, money, monthIndex, monthName, months, plural, shortMonth } from "@/domain/format";
import { goalInfo, savedByMonth } from "@/domain/goals";
import {
  allItems, balanceCount, byPerson, categoryRanking, drawnRange, essentialBar, essentialSummary, invoiceRows, monthSummary, monthsFrom, sumOf,
  topCardSpends, yearOverview, yearTotals, type HomeView,
} from "@/domain/stats";
import type { AppData, Item } from "@/domain/types";
import { must } from "@/domain/must";

// cores dos gráficos de categoria: 8 posições validadas, nos dois temas; da 9ª em diante somam em "Outras"
const PALETTE = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `var(--color-c${n})`);
const lower = (m: number) => longMonth(m).toLowerCase();
const pctText = (v: number) => `${Math.round(v * 100)}%`;
const grid2 = "grid items-start gap-5 max-md:gap-4 md:grid-cols-2";

export function Overview({ data, view }: { data: AppData; view: HomeView }) {
  const { month, person } = useView();
  const limit = useLimit(data);
  const now = monthIndex(data.today);
  const year = Math.floor(month / 12);
  const items = useMemo(() => byPerson(allItems(data), person), [data, person]);
  const moves = useMemo(() => byPerson(data.moves, person), [data, person]);

  return (
    <>
      <nav aria-label="Período da visão geral" className="inline-flex self-start rounded-2xl border border-line/80 bg-ink/5 p-1 max-md:self-stretch">
        {([["mes", "/", "Mês"], ["ano", "/?visao=ano", `Ano de ${year}`]] as const).map(([id, href, label]) => (
          <Link key={id} href={href} scroll={false} aria-current={view === id ? "page" : undefined}
            className="inline-flex min-h-10 flex-1 items-center justify-center whitespace-nowrap rounded-xl px-5 font-semibold text-muted no-underline hover:text-ink aria-[current=page]:bg-surface aria-[current=page]:text-ink aria-[current=page]:shadow-[0_1px_3px_rgb(0_0_0/0.12),inset_0_1px_0_var(--glass-highlight)]">
            {label}
          </Link>
        ))}
      </nav>
      {view === "mes" ? (
        <>
          <MonthHero items={items} limit={limit} now={now} />
          <div className={grid2}>
            <Essentials data={data} items={items} pct={limit.pct} />
            <GoalsBrief data={data} now={now} />
          </div>
          <div className={grid2}>
            <WhereItWent data={data} items={items} />
            <MonthCard items={items} />
          </div>
        </>
      ) : (
        <>
          <YearSummary items={items} moves={moves} year={year} now={now} pctOf={limit.pctOf} />
          <IncomeVsExpense items={items} moves={moves} year={year} now={now} limit={limit} />
          <div className={grid2}>
            <YearRanking data={data} items={items} year={year} now={now} />
            <TopCard title={`Top 15 no cartão em ${year}`} note="Faturas até o mês atual. Parcelas da mesma loja somam juntas."
              list={topCardSpends(items, year * 12, Math.min(year * 12 + 11, now))} />
          </div>
          <CardSection data={data} items={items} year={year} now={now} pctOf={limit.pctOf} />
          <Categories data={data} items={items} year={year} now={now} />
          <GoalsSection data={data} year={year} now={now} />
        </>
      )}
    </>
  );
}

function Key({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <i className={cx("inline-block h-3 w-3.5 flex-none rounded-[3px]", className)} style={style} />;
}

/** A régua do mês: o que entrou é a régua, o gasto a preenche, o traço é o limite. */
function MonthHero({ items, limit, now }: { items: Item[]; limit: ReturnType<typeof useLimit>; now: number }) {
  const { month } = useView();
  const s = monthSummary(items, month, limit.pct);
  const future = month > now && !s.inc;
  const scale = Math.max(s.inc, s.out, 1);
  const at = (v: number) => `${(v / scale) * 100}%`;
  const label = future ? "Já comprometido para" : s.left < 0 ? "Faltou em" : "Sobrou em";
  const facts: [string, number, boolean?][] = [
    ["Ganhei", s.inc],
    [`Gastei${s.inc ? `, ${Math.round((s.out / s.inc) * 100)}% do que ganhei` : ""}`, s.out],
    [s.over ? `Passei do limite de ${limit.pct}% em` : `Folga até o limite de ${limit.pct}%`, s.over || s.cap - s.out, s.over > 0],
  ];
  return (
    <section data-tour="resumo" aria-label={`Resumo de ${lower(month)}`} className={cx(panelCls, "gap-5 p-7 max-md:p-5")}>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div>
          <div className="font-semibold text-muted">{label} {lower(month)}</div>
          <div className={cx(numCls, "text-[56px] leading-[1.05] max-md:text-[42px]", !future && s.left < 0 ? "text-neg" : "text-ink")}>
            {money(future ? s.out : Math.abs(s.left))}
          </div>
        </div>
        <dl className="flex flex-wrap gap-x-9 gap-y-3 max-md:grid max-md:w-full max-md:grid-cols-2">
          {facts.map(([dt, dd, bad]) => (
            <div key={dt} className="max-w-[190px] max-md:max-w-none">
              <dt className="text-[13px] text-muted">{dt}</dt>
              <dd className={cx(numCls, "text-xl", bad && "text-neg")}>{money(dd)}</dd>
            </div>
          ))}
        </dl>
      </div>
      {(s.inc > 0 || s.out > 0) && (
        <div className="flex flex-col gap-2.5">
          <div className="relative h-4 rounded-full bg-ink/7 shadow-[inset_0_1px_2px_rgb(0_0_0/0.08)]" role="img"
            aria-label={`Gastei ${money(s.out)} de ${money(s.inc)} que entraram. Limite: ${money(s.cap)}.`}>
            {s.inc > 0 && <span className="absolute inset-y-0 left-0 rounded-full bg-track shadow-[inset_0_0_0_1px_var(--color-line-strong)]" style={{ width: at(s.inc) }} />}
            <span className={cx("absolute inset-y-0 left-0 rounded-l-full bg-ink", s.out <= s.inc && "rounded-r-full")} style={{ width: at(Math.min(s.out, s.inc)) }} />
            {s.out > s.inc && <span className="absolute inset-y-0 rounded-r-full bg-neg" style={{ left: at(s.inc), width: at(s.out - s.inc) }} />}
            {s.cap > 0 && <span className="absolute -inset-y-1.5 w-0 border-l-2 border-dashed border-muted" style={{ left: at(s.cap) }} />}
          </div>
          <div className="flex flex-wrap gap-x-4.5 gap-y-1.5 text-[13px] text-muted" aria-hidden="true">
            <span className="inline-flex items-center gap-1.5"><Key className="bg-ink" />Gastos</span>
            <span className="inline-flex items-center gap-1.5"><Key className="bg-track shadow-[inset_0_0_0_1px_var(--color-line-strong)]" />Entradas</span>
            <span className="inline-flex items-center gap-1.5"><Key className="w-0.5 rounded-none border-l-2 border-dashed border-muted" />Limite de {limit.pct}%: {money(s.cap)}</span>
            {s.out > s.inc && <span className="inline-flex items-center gap-1.5"><Key className="bg-neg" />Acima do que entrou</span>}
          </div>
        </div>
      )}
    </section>
  );
}

/** Do limite do mês: quanto foi com essenciais, quanto com o resto e quanto ainda sobra. */
function Essentials({ data, items, pct }: { data: AppData; items: Item[]; pct: number }) {
  const { month } = useView();
  const ids = new Set(data.categories.filter((c) => c.type === "out" && c.essential).map((c) => c.id));
  const e = essentialSummary(items, ids, month, pct);
  const names = data.categories.filter((c) => ids.has(c.id)).map((c) => c.name);
  return (
    <section className={panelCls} aria-labelledby="essenciais">
      <PanelHead id="essenciais" title="Gastos" sub={names.length ? `${names.join(", ")}.` : undefined}>
        <Link href="/categorias" className={btn.ghost}>{names.length ? "Mudar categorias" : "Escolher categorias"}</Link>
      </PanelHead>
      {!names.length ? (
        <p className="text-muted">Marque as categorias que são essenciais, como moradia, mercado e saúde, para ver quanto elas levam do limite de gastos e quanto sobra para o resto.</p>
      ) : (
        <>
          <dl className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(150px,1fr))]">
            {([
              [`Essenciais${e.share !== null ? `, ${pctText(e.share)} do limite` : ""}`, money(e.spent), ""],
              [`Resto dentro do limite${e.otherInShare !== null ? `, ${pctText(e.otherInShare)}` : ""}`, money(e.otherIn), ""],
              e.left < 0 ? ["Passou do limite em", money(-e.left), "text-neg"] : [`Sobrando${e.leftShare !== null ? `, ${pctText(e.leftShare)}` : ""}`, money(e.left), "text-pos"],
            ] as const).map(([dt, dd, tone]) => (
              <div key={dt}>
                <dt className="text-[13px] text-muted">{dt}</dt>
                <dd className={cx(numCls, "text-[24px] leading-tight", tone)}>{dd}</dd>
              </div>
            ))}
          </dl>
          {e.cap > 0 && <EssentialBar cap={e.cap} spent={e.spent} other={e.other} />}
          <p className="text-[13px] text-muted">
            {e.cap ? `Limite de ${pct}% das entradas: ${money(e.cap)}. Sobrando = limite − essenciais − resto.` : `Sem entradas em ${lower(month)}, não há limite para comparar.`}
          </p>
        </>
      )}
    </section>
  );
}

/** Barra com essenciais e o resto lado a lado; o que passou do limite aparece em vermelho, depois da marca do limite. */
function EssentialBar({ cap, spent, other }: { cap: number; spent: number; other: number }) {
  const bar = essentialBar(cap, spent, other);
  const w = (v: number) => `${(v / bar.scale) * 100}%`;
  return (
    <div className="flex flex-col gap-2">
      <div className="relative h-3 rounded-full bg-track" aria-hidden="true">
        <span className="absolute inset-0 flex gap-0.5 overflow-hidden rounded-full">
          {bar.spent > 0 && <span className="h-full bg-out" style={{ width: w(bar.spent) }} />}
          {bar.other > 0 && <span className="h-full bg-out/40" style={{ width: w(bar.other) }} />}
          {bar.left > 0 && <span className="h-full bg-pos/40" style={{ width: w(bar.left) }} />}
          {bar.over > 0 && <span className="h-full bg-neg" style={{ width: w(bar.over) }} />}
        </span>
        <span className="absolute -inset-y-1.5 w-0 border-l-2 border-dashed border-ink" style={{ left: w(cap) }} />
      </div>
      <div className="flex flex-wrap gap-x-4.5 gap-y-1.5 text-[13px] text-muted" aria-hidden="true">
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-out" />Essenciais</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-out/40" />Resto</span>
        {bar.left > 0 && <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-pos/40" />Sobrando</span>}
        {bar.over > 0 && <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-neg" />Passou do limite</span>}
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-0 border-l-2 border-dashed border-ink" />Limite</span>
      </div>
    </div>
  );
}

function MonthCard({ items }: { items: Item[] }) {
  const { month } = useView();
  const s = monthSummary(items, month, 100);
  return (
    <TopCard title={`Cartão em ${lower(month)}`} list={topCardSpends(items, month, month)}
      head={<div className="flex items-center gap-2"><span className={cx(numCls, "text-xl")}>{money(s.card)}</span><Link href="/cartoes" className={btn.ghost}>Ver faturas</Link></div>}
      note="As 15 lojas com mais gasto nas faturas do mês." />
  );
}

function YearSummary({ items, moves, year, now, pctOf }: { items: Item[]; moves: AppData["moves"]; year: number; now: number; pctOf: (month: number) => number }) {
  const rows = yearOverview({ items, moves, year, pctOf, now });
  const t = yearTotals(rows, now);
  const b = balanceCount(rows, now);
  const active = b.positive + b.negative;
  const stats: [string, React.ReactNode, string?, React.ReactNode?][] = [
    ["Entrou", money(t.inc)],
    ["Saiu", money(t.out)],
    [t.left < 0 ? "Faltou" : "Sobrou", money(Math.abs(t.left)), t.left < 0 ? "text-neg" : "text-pos"],
    ["Meses no positivo", b.positive, "text-pos"],
    ["Meses no negativo", b.negative, b.negative ? "text-neg" : undefined, b.negative > 0 && `Faltaram, em média, ${money(b.avgShort)}`],
  ];
  return (
    <section className={panelCls} aria-labelledby="ano-resumo">
      <PanelHead id="ano-resumo" title={`Resumo de ${year}`} sub={active ? `Até o mês atual, em ${months(active)} com lançamentos.` : "Ainda não há lançamentos até o mês atual."} />
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] max-md:grid-cols-2 max-md:gap-y-4">
        {stats.map(([dt, dd, tone, note], i) => (
          <div key={dt} className={cx("px-4 md:border-l md:border-line", i === 0 && "md:border-l-0 md:pl-0", "max-md:px-0 max-md:odd:pr-3")}>
            <dt className="text-[13px] text-muted">{dt}</dt>
            <dd className={cx(numCls, "text-2xl", tone)}>{dd}</dd>
            {note && <dd className="text-[13px] text-muted">{note}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}

function IncomeVsExpense({ items, moves, year, now, limit }: { items: Item[]; moves: AppData["moves"]; year: number; now: number; limit: ReturnType<typeof useLimit> }) {
  const { month, setMonth } = useView();
  const rows = yearOverview({ items, moves, year, pctOf: limit.pctOf, now });
  const [from, to] = drawnRange(rows.map((r) => !!(r.inc || r.out || r.saved)), now - year * 12);
  const cut = (values: number[]) => values.map((v, i) => (i >= from && i < to ? v : null));
  const active = rows.filter((r) => (r.inc || r.out) && r.month <= now);
  const overs = active.filter((r) => r.over > 0);
  const totalOver = overs.reduce((a, r) => a + r.over, 0);
  return (
    <section className={panelCls}>
      <PanelHead title={`Ganhos x gastos em ${year}`} sub="Ajuste o limite de gastos e veja em quais meses vocês passaram dele. Toque num mês para abri-lo.">
        <LimitControl {...limit} slider />
      </PanelHead>
      <LineChart
        labels={rows.map((r) => monthName(r.month))}
        height={280} minWidth={720}
        selected={month - year * 12}
        onSelect={(i) => setMonth(rows[i].month)}
        describe={(i) => `${longMonth(rows[i].month)}: ganhos ${money(rows[i].inc)}, gastos ${money(rows[i].out)}, aportes ${money(rows[i].saved)}, limite ${money(rows[i].limit)}${rows[i].over ? `, passou em ${money(rows[i].over)}` : ""}`}
        series={[
          { label: "Limite de gastos", color: "var(--color-ink)", dash: "7 5", values: cut(rows.map((r) => r.limit)) },
          { label: "Aportes nas metas (total)", color: "var(--color-saved)", values: cut(rows.map((r) => r.saved)), dots: true },
          { label: "Ganhos", color: "var(--color-in)", values: cut(rows.map((r) => r.inc)), dots: true },
          { label: "Gastos (anel vermelho: passou do limite)", color: "var(--color-out)", values: cut(rows.map((r) => r.out)), dots: true, ring: rows.map((r) => r.over > 0) },
        ]}
      />
      <Notice tone={overs.length ? "bad" : active.length ? "ok" : undefined}>
        <strong>{overs.length ? `Passou do limite em ${overs.length} de ${months(active.length)}.` : active.length ? "Nenhum mês passou do limite." : "Lance entradas e saídas para ver a comparação."}</strong>{" "}
        {overs.length ? `Total ultrapassado: ${money(totalOver)}, em média ${money(Math.round(totalOver / active.length))} por mês.` : ""}
      </Notice>
      <TableToggle label={`Tabela de ganhos e gastos de ${year}`}>
        <table className={tableCls}>
          <thead><tr><th scope="col">Mês</th><th scope="col">Ganhei</th><th scope="col">Gastei</th><th scope="col">Aportei</th><th scope="col">Limite</th><th scope="col">Ultrapassei</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.month}>
                <th scope="row">{shortMonth(r.month)}</th>
                <td>{money(r.inc)}</td><td>{money(r.out)}</td><td>{money(r.saved)}</td><td>{money(r.limit)}</td>
                <td className={r.over ? "font-semibold text-neg" : ""}>{r.over ? `▲ ${money(r.over)}` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableToggle>
    </section>
  );
}

function CardSection({ data, items, year, now, pctOf }: { data: AppData; items: Item[]; year: number; now: number; pctOf: (month: number) => number }) {
  const { month } = useView();
  const [next, setNext] = useState(false);
  const range = monthsFrom(next ? month : year * 12);
  const rows = invoiceRows({ items, invoiceItems: items.filter((x) => x.cardId), range, pctOf, now });
  return (
    <section className={panelCls}>
      <PanelHead title={next ? "Cartão de crédito: próximas 12 faturas" : `Cartão de crédito em ${year}`} sub={`Soma das faturas de todos os cartões, comparada com a receita e o limite de ${pctOf(month)}%.`}>
        <Segmented label="Período" value={next} onChange={setNext} options={[{ value: false, label: "Ano inteiro" }, { value: true, label: "Próximas 12" }]} />
      </PanelHead>
      {data.cards.length ? <InvoiceChart rows={rows} /> : <p className="text-muted">Cadastre um cartão na aba <Link href="/cartoes" className="font-semibold text-brand">Cartões</Link> para ver as faturas aqui.</p>}
    </section>
  );
}

function Categories({ data, items, year, now }: { data: AppData; items: Item[]; year: number; now: number }) {
  const [hidden, setHidden] = useState<string[]>([]);
  const range = monthsFrom(year * 12);
  const out = items.filter((x) => x.type === "out" && x.month >= range[0] && x.month <= range[11]);
  const cats = data.categories.filter((c) => c.type === "out");
  const many = cats.length > 8;
  const used = cats.map((c, slot) => ({ ...c, slot })).filter((c) => out.some((x) => x.categoryId === c.id));
  const groups = used.filter((c) => !many || c.slot < 7).map((c) => ({ name: c.name, color: PALETTE[c.slot], ids: [c.id] }));
  const rest = many ? used.filter((c) => c.slot >= 7) : [];
  if (rest.length) groups.push({ name: "Outras", color: PALETTE[7], ids: rest.map((c) => c.id) });
  const matrix = groups.map((g) => ({ ...g, values: range.map((m) => sumOf(out.filter((x) => x.month === m && g.ids.includes(x.categoryId)))) }));
  const [from, to] = drawnRange(range.map((m) => out.some((x) => x.month === m)), now - year * 12);
  const shown = matrix.filter((g) => !hidden.includes(g.name));
  const totals = range.map((_, i) => matrix.reduce((a, g) => a + g.values[i], 0));
  const cell = (v: number) => (v ? money(v) : "—");
  return (
    <section className={panelCls}>
      <PanelHead title={`Gastos por categoria em ${year}`} sub="Toque em uma categoria para esconder ou mostrar." />
      {!out.length ? <p className="text-muted">Nenhuma saída lançada em {year}.</p> : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {matrix.map((g) => {
              const on = !hidden.includes(g.name);
              return (
                <button key={g.name} type="button" aria-pressed={on} onClick={() => setHidden(on ? [...hidden, g.name] : hidden.filter((h) => h !== g.name))}
                  className={cx("inline-flex min-h-10 items-center gap-2 rounded-full border px-3.5", on ? "border-line-strong/70 bg-surface/70" : "border-dashed border-line-strong/60 text-muted line-through")}>
                  <span aria-hidden="true" className="w-4 border-t-[3px]" style={{ borderColor: on ? g.color : "var(--color-line-strong)" }} />{g.name}
                </button>
              );
            })}
          </div>
          <LineChart
            labels={range.map(monthName)} height={280} minWidth={720}
            describe={(i) => `${longMonth(range[i])}: ${shown.map((g) => `${g.name} ${money(g.values[i])}`).join(", ")}`}
            series={shown.map((g) => ({ label: g.name, color: g.color, values: g.values.map((v, i) => (i >= from && i < to ? v : null)), dots: true, hideFromLegend: true }))}
          />
          <TableToggle label={`Tabela de categorias de ${year}`}>
            <table className={tableCls}>
              <thead><tr><th scope="col">Categoria</th>{range.map((m) => <th scope="col" key={m}>{monthName(m)}</th>)}<th scope="col">Total</th></tr></thead>
              <tbody>
                {matrix.map((g) => (
                  <tr key={g.name}><th scope="row">{g.name}</th>{g.values.map((v, i) => <td key={i}>{cell(v)}</td>)}<td className="font-semibold">{cell(g.values.reduce((a, v) => a + v, 0))}</td></tr>
                ))}
                <tr className="font-semibold"><th scope="row">Total do mês</th>{totals.map((v, i) => <td key={i}>{cell(v)}</td>)}<td>{cell(totals.reduce((a, v) => a + v, 0))}</td></tr>
              </tbody>
            </table>
          </TableToggle>
        </>
      )}
    </section>
  );
}

/** Linha de ranking: nome, valor e uma barra proporcional ao maior. */
function Meter({ name, value, extra, pct, lead }: { name: React.ReactNode; value: string; extra?: string; pct: number; lead?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="flex min-w-0 items-baseline gap-2">{lead}<span className="truncate">{name}</span></span>
        <span className="whitespace-nowrap"><span className="font-semibold">{value}</span>{extra && <span className="ml-1.5 text-muted">{extra}</span>}</span>
      </div>
      <Bar pct={pct} tone="out" />
    </div>
  );
}

function WhereItWent({ data, items }: { data: AppData; items: Item[] }) {
  const { month } = useView();
  const out = items.filter((x) => x.type === "out" && x.month === month);
  const sum = sumOf(out);
  const rows = data.categories.map((c) => ({ name: c.name, id: c.id, essential: c.essential, cents: sumOf(out.filter((x) => x.categoryId === c.id)) }))
    .filter((r) => r.cents).sort((a, b) => b.cents - a.cents);
  return (
    <section className={panelCls}>
      <PanelHead title="Para onde foi o dinheiro" sub={`Saídas de ${lower(month)} por categoria, com a parte de cada uma no total.`} />
      {!rows.length && (
        <div className="flex flex-col items-start gap-3 text-muted">Nenhuma saída neste mês.<Link href="/saidas" className={btn.base}>Lançar saída</Link></div>
      )}
      {rows.map((r) => (
        <Meter key={r.id} pct={(r.cents / rows[0].cents) * 100} value={money(r.cents)} extra={`${Math.round((r.cents / sum) * 100)}%`}
          name={<>{r.name}{r.essential && <span className="ml-2 text-xs text-muted">essencial</span>}</>} />
      ))}
    </section>
  );
}

function YearRanking({ data, items, year, now }: { data: AppData; items: Item[]; year: number; now: number }) {
  const { income, rows } = categoryRanking(items, year, now);
  const share = (v: number | null) => (v === null ? "—" : v < 0.01 ? "<1%" : `${Math.round(v * 100)}%`);
  return (
    <section className={panelCls}>
      <PanelHead title={`Onde mais gastamos em ${year}`} sub={income ? `Parte de cada categoria nos ${money(income)} que entraram, até o mês atual.` : "Sem entradas no ano para calcular o percentual."} />
      {!rows.length && <p className="text-muted">Nenhuma saída até agora em {year}.</p>}
      {rows.map((r, i) => (
        <Meter key={r.categoryId} lead={<Rank n={i + 1} />} name={data.categories.find((c) => c.id === r.categoryId)?.name}
          value={share(r.share)} extra={money(r.cents)} pct={(r.cents / rows[0].cents) * 100} />
      ))}
    </section>
  );
}

function TopCard({ title, note, list, head }: { title: string; note?: string; list: ReturnType<typeof topCardSpends>; head?: React.ReactNode }) {
  return (
    <section className={panelCls}>
      <PanelHead title={title} sub={note}>{head}</PanelHead>
      {!list.length && <p className="text-muted">Nenhuma compra no cartão.</p>}
      <ol className="-my-2">
        {list.map((x, i) => (
          <ItemRow key={x.name} lead={<Rank n={i + 1} />} name={x.name} meta={plural(x.count, "lançamento", "lançamentos")} value={money(x.cents)} />
        ))}
      </ol>
    </section>
  );
}

function GoalsBrief({ data, now }: { data: AppData; now: number }) {
  return (
    <section className={panelCls}>
      <PanelHead title="Metas">
        <Link href="/metas" className={btn.ghost}>{data.goals.length ? "Ver metas" : "Criar meta"}</Link>
      </PanelHead>
      {!data.goals.length && <p className="text-muted">Nenhuma meta ainda.</p>}
      <div className="flex flex-col gap-4">
        {data.goals.map((g) => {
          const info = goalInfo(g, data.moves, now);
          return (
            <div key={g.id} className="flex flex-col gap-1.5">
              <div className="flex justify-between gap-3 font-semibold"><span className="truncate">{g.name}</span><span>{Math.round(info.pct)}%</span></div>
              <Bar pct={info.pct} />
              <span className="text-[13px] text-muted">{money(info.saved)} de {money(g.target)}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function GoalsSection({ data, year, now }: { data: AppData; year: number; now: number }) {
  const range = monthsFrom(year * 12);
  return (
    <section className={panelCls}>
      <PanelHead title="Metas em andamento" sub={`Total guardado pelo casal, mês a mês em ${year}. A linha tracejada é o objetivo.`} />
      {!data.goals.length && <p className="text-muted">Crie uma meta na aba <Link href="/metas" className="font-semibold text-brand">Metas</Link>.</p>}
      {data.goals.map((g) => {
        const info = goalInfo(g, data.moves, now);
        const begin = Math.min(g.start, ...data.moves.filter((m) => m.goalId === g.id).map((m) => m.month));
        const saved = savedByMonth(g, data.moves, range);
        const values = range.map((m, i) => (m >= begin && m <= now ? saved[i] : null));
        const eta = info.need === 0 ? "Objetivo alcançado" : info.arrival === null ? "Sem previsão: a média recente não é positiva"
          : `Pela média: ${months(must(info.need))}, chega em ${shortMonth(info.arrival)}` + (g.due === null ? ""
            : info.arrival > g.due ? `, ${months(info.arrival - g.due)} depois da data` : info.arrival < g.due ? `, ${months(g.due - info.arrival)} antes da data` : ", na data");
        return (
          <div key={g.id} className="flex flex-col gap-2 border-t border-line pt-4 first-of-type:border-t-0 first-of-type:pt-0">
            <div className="flex items-baseline justify-between gap-3"><h3>{g.name}</h3><span className="font-semibold">{Math.round(info.pct)}%</span></div>
            <div className={subCls}>{money(info.saved)} de {money(g.target)}</div>
            <LineChart
              labels={range.map(monthName)} height={160} minWidth={660}
              describe={(i) => `${longMonth(range[i])}: ${values[i] === null ? "sem dados" : money(values[i])}`}
              series={[
                { label: "Guardado", color: "var(--color-brand)", values, dots: true, pointLabels: true },
                { label: `Objetivo: ${money(g.target)}`, color: "var(--color-ink)", dash: "7 5", values: range.map(() => g.target) },
              ]}
            />
            <div className="text-sm">{eta}</div>
          </div>
        );
      })}
    </section>
  );
}
