"use client";

import { useState } from "react";
import { useController } from "react-hook-form";
import { FormError, MoneyInput, MonthInput, settle, TextInput, useZodForm } from "@/components/form";
import { Icon } from "@/components/icon";
import { LineChart } from "@/components/line_chart";
import { useView } from "@/components/shell";
import { Sheet } from "@/components/sheet";
import { Bar, btn, Confirm, cx, DeleteButton, ErrorText, ItemRow, numCls, PanelHead, panelCls, Segmented, useAction } from "@/components/ui";
import { longMonth, maskMoney, money, monthIndex, monthIso, monthName, months, shortMonth } from "@/domain/format";
import { goalSchema, moveEditSchema, moveSchema } from "@/domain/forms";
import { goalInfo, savedByMonth } from "@/domain/goals";
import { monthsFrom, sumOf } from "@/domain/stats";
import type { AppData, Goal, Move } from "@/domain/types";
import { addGoal, addMove, clearGoalInitial, deleteGoal, deleteMove, updateGoal, updateMove } from "@/server/actions";
import { must } from "@/domain/must";

const twoCols = "grid items-start gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr))] max-md:gap-4";

export function Goals({ data }: { data: AppData }) {
  const [selected, setSelected] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const now = monthIndex(data.today);
  const goal = data.goals.find((g) => g.id === selected) ?? data.goals.at(0);
  return (
    <>
      <section className={panelCls} aria-labelledby="metas-titulo">
        <PanelHead id="metas-titulo" title="Metas" sub="Toque numa meta para ver a previsão, registrar aportes e o histórico.">
          <button type="button" data-tour="nova-meta" className={btn.primary} onClick={() => setCreating(true)}><Icon name="plus" />Nova meta</button>
        </PanelHead>
        {!data.goals.length && (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line-strong/60 px-4 py-8 text-center text-muted">
            Crie a primeira meta para começar a acompanhar os aportes.
          </div>
        )}
        <div role="group" aria-label="Escolher meta" className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(240px,1fr))]">
          {data.goals.map((g) => {
            const info = goalInfo(g, data.moves, now);
            return (
              <button key={g.id} type="button" aria-pressed={g.id === goal?.id} onClick={() => setSelected(g.id)}
                className="flex min-h-[118px] flex-col gap-2.5 rounded-[20px] border border-line bg-surface/55 p-4 text-left transition-colors hover:border-line-strong aria-pressed:border-2 aria-pressed:border-brand aria-pressed:bg-brand-soft/70">
                <span className="flex w-full justify-between gap-3"><span className="font-semibold">{g.name}</span><span className={numCls}>{Math.round(info.pct)}%</span></span>
                <Bar pct={info.pct} className="mt-auto w-full" />
                <span className="text-[13px] text-muted">{money(info.saved)} de {money(g.target)}</span>
              </button>
            );
          })}
        </div>
      </section>
      {goal && <GoalDetail key={goal.id} data={data} goal={goal} now={now} />}
      <Sheet open={creating} onClose={() => setCreating(false)} title="Nova meta">
        {creating && <GoalForm now={now} onDone={(id) => { setSelected(id); setCreating(false); }} />}
      </Sheet>
    </>
  );
}

/** Nova meta ou, com `goal`, edição dela. A data que a meta já tinha pode ficar, mesmo vencida. */
export function GoalForm({ now, goal, onDone }: { now: number; goal?: Goal; onDone: (id: number) => void }) {
  const { notify } = useView();
  const currentDue = goal?.due == null ? null : monthIso(goal.due);
  const form = useZodForm(goalSchema(now, currentDue), goal
    ? { name: goal.name, target: maskMoney(String(goal.target)), initial: goal.initial ? maskMoney(String(goal.initial)) : "", due: currentDue ?? "" }
    : { name: "", target: "", initial: "", due: "" });
  const { control, handleSubmit, formState: { isSubmitting } } = form;
  const submit = handleSubmit((v) => goal
    ? settle(form, updateGoal(goal.id, v), () => { notify("Meta atualizada"); onDone(goal.id); })
    : settle(form, addGoal(v), (id) => { notify("Meta criada"); onDone(id); }));
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
      <TextInput control={control} name="name" label="Nome" maxLength={60} placeholder="Ex.: Viagem…" />
      <MoneyInput control={control} name="target" label="Quanto queremos juntar (R$)" />
      <MoneyInput control={control} name="initial" label={goal ? "Quanto já tínhamos antes da meta (R$, opcional)" : "Quanto já temos (R$, opcional)"}
        hint={goal ? "Fica fora da média. Deixe vazio para tirar." : undefined} />
      <MonthInput control={control} name="due" label="Até quando (opcional)" optional />
      <FormError form={form} />
      <button className={cx(btn.primary, btn.block, "min-h-12 rounded-2xl")} disabled={isSubmitting}>{isSubmitting ? "Salvando…" : goal ? "Salvar alterações" : "Criar meta"}</button>
    </form>
  );
}

function GoalDetail({ data, goal, now }: { data: AppData; goal: Goal; now: number }) {
  const [view, setView] = useState<"path" | "flow">("path");
  const [sheet, setSheet] = useState<{ kind: "goal" } | { kind: "move"; move: Move } | null>(null);
  const close = () => setSheet(null);
  const { pending, error, run } = useAction();
  const info = goalInfo(goal, data.moves, now);
  const own = data.moves.filter((m) => m.goalId === goal.id);
  const due = goal.due;

  const span = info.span === 1 ? "do último mês" : `dos últimos ${info.span} meses`;
  const math = monthsFrom(now - info.span + 1, info.span).map((m) => ({ m, v: sumOf(own.filter((x) => x.month === m)) }));

  const lead = info.need === 0 ? "Situação" : info.arrival !== null ? "No ritmo atual, vocês chegam em" : "No ritmo atual";
  const answer = info.need === 0 ? "Objetivo alcançado" : info.arrival !== null ? longMonth(info.arrival) : "Sem previsão";
  const after = info.need ? ` (${months(info.need)})` : "";
  let tone: "ok" | "bad" | null = null, verdict: string, advice: string;
  if (info.need === 0) { tone = "ok"; verdict = "Objetivo alcançado"; advice = "Vocês já juntaram o valor desta meta."; }
  else if (info.arrival === null) {
    tone = "bad";
    verdict = due !== null ? "No ritmo atual não dá para chegar na data desejada" : "A média recente é zero ou negativa";
    advice = "Façam um aporte para voltar a ter previsão." + (due !== null ? ` Para chegar até ${longMonth(due)}, guardem ${money(info.required)} por mês.` : "");
  } else if (due === null) { verdict = "Sem data desejada"; advice = "Usem “Editar meta” para definir uma data e saber se chegam antes ou depois."; }
  else if (due < now) { tone = "bad"; verdict = `A data desejada (${longMonth(due)}) já passou`; advice = `Pela média, vocês chegam ${months(info.arrival - due)} depois.`; }
  else if (info.arrival > due) { tone = "bad"; verdict = `${months(info.arrival - due)} depois da data desejada (${longMonth(due)})`; advice = `Para chegar a tempo, guardem ${money(info.required)} por mês.`; }
  else if (info.arrival < due) { tone = "ok"; verdict = `${months(due - info.arrival)} antes da data desejada (${longMonth(due)})`; advice = "Mantendo esse ritmo, sobra folga."; }
  else { tone = "ok"; verdict = "Bem na data desejada"; advice = "Exatamente no mês definido."; }

  // caminho: até 12 meses de histórico e 24 de projeção
  const begin = Math.min(goal.start, now, ...own.map((m) => m.month));
  const past = monthsFrom(Math.max(begin, now - 11), now - Math.max(begin, now - 11) + 1);
  const ahead = info.need ? Math.min(info.need, 24) : 0;
  const path = past.concat(monthsFrom(now + 1, ahead));
  const saved = savedByMonth(goal, data.moves, past);
  const base = saved[saved.length - 1];
  const real = path.map((_, i) => (i < past.length ? saved[i] : null));
  const projected = path.map((_, i) => (ahead && i >= past.length - 1 ? Math.min(goal.target, base + info.avg * (i - past.length + 1)) : null));
  const flowMonths = monthsFrom(now - 11);
  const flow = flowMonths.map((m) => sumOf(own.filter((x) => x.month === m)));
  const flowMax = Math.max(1, ...flow.map(Math.abs));

  return (
    <>
      <div className={twoCols}>
        <section className={panelCls} aria-labelledby="meta-titulo">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="meta-titulo" className="text-[22px]">{goal.name}</h2>
            <div className="flex flex-wrap gap-1">
              <button type="button" className={btn.base} onClick={() => setSheet({ kind: "goal" })}><Icon name="edit" />Editar meta</button>
              <Confirm className={btn.danger} label={`Excluir a meta ${goal.name}`} confirm="Excluir a meta?" disabled={pending} onConfirm={() => run(() => deleteGoal(goal.id))}>
                <Icon name="trash" />Excluir meta
              </Confirm>
            </div>
          </div>
          <div>
            <div className="text-sm text-muted">{money(info.saved)} de {money(goal.target)}{info.left ? `, faltam ${money(info.left)}` : ""}</div>
            <Bar pct={info.pct} className="mt-2.5 h-2.5" />
          </div>
          <div>
            <div className="text-sm text-muted">{lead}</div>
            <div className={cx(numCls, "text-[30px] leading-tight max-md:text-[26px]")}>{answer}<span className="text-xl font-medium text-muted">{after}</span></div>
            <div className="text-sm text-muted">Previsão com base na média {span}: {money(info.avg)} por mês</div>
          </div>
          <div className={cx("flex gap-2.5 rounded-2xl px-3.5 py-3", tone === "ok" ? "bg-brand-soft" : tone === "bad" ? "bg-neg-soft" : "bg-surface-2/80")}>
            {tone && <span className={tone === "ok" ? "text-brand" : "text-neg"}><Icon name={tone === "ok" ? "check" : "alert"} /></span>}
            <div><div className="font-semibold">{verdict}</div><div className="text-sm">{advice}</div></div>
          </div>
          <details className="group/math">
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand">Como a média foi calculada</summary>
            <div className="flex flex-wrap items-center gap-1.5">
              {math.map(({ m, v }) => (
                <span key={m} className="rounded-full border border-line px-2.5 py-1 text-[13px]">{shortMonth(m)}: {v < 0 ? "−" : "+"}{money(Math.abs(v))}</span>
              ))}
              {info.span > 1 && <span className="text-[13px] text-muted">somados e divididos por {info.span}</span>}
            </div>
          </details>
          <ErrorText>{error}</ErrorText>
        </section>
        <MoveForm goal={goal} now={now} />
      </div>

      <section className={panelCls} aria-labelledby="mes-a-mes">
        <PanelHead id="mes-a-mes" title="Mês a mês">
          <Segmented label="Gráfico" value={view} onChange={setView} options={[{ value: "path", label: "Caminho até o objetivo" }, { value: "flow", label: "Aportes e retiradas" }]} />
        </PanelHead>
        {view === "path" ? (
          <LineChart
            labels={path.map(shortMonth)} height={220} minWidth={Math.max(480, path.length * 46)}
            describe={(i) => `${longMonth(path[i])}: ${i < past.length ? money(must(real[i])) : `projeção ${money(must(projected[i]))}`}`}
            series={[
              { label: "Guardado", color: "var(--color-brand)", values: real, dots: true },
              { label: "Previsão", color: "var(--color-brand)", dash: "3 4", values: projected },
              { label: `Objetivo: ${money(goal.target)}`, color: "var(--color-ink)", dash: "7 5", values: path.map(() => goal.target) },
            ]}
          />
        ) : (
          <>
            <p className="text-[13px] text-muted">Para cima: quanto entrou na meta. Para baixo: quanto saiu.</p>
            <div className="overflow-x-auto scrollbar-none">
              <div role="img" aria-label={`Aportes e retiradas: ${flowMonths.map((m, i) => `${longMonth(m)}, ${money(flow[i])}`).join("; ")}.`}
                className="grid min-w-[520px] grid-cols-12 gap-2">
                {flowMonths.map((m, i) => (
                  <div key={m} title={`${longMonth(m)}: ${money(flow[i])}`} className="flex min-w-0 flex-col items-center gap-1">
                    <span className="text-xs whitespace-nowrap text-muted">{flow[i] ? `${flow[i] > 0 ? "+" : "−"}${money(Math.abs(flow[i])).replace(/,00$/, "")}` : ""}</span>
                    <span className="flex h-32 w-full items-end justify-center border-b border-line-strong">
                      {flow[i] > 0 && <span className="w-[70%] rounded-t-md rounded-b-xs bg-brand" style={{ height: `${(flow[i] / flowMax) * 100}%` }} />}
                    </span>
                    <span className="flex h-8 w-full items-start justify-center">
                      {flow[i] < 0 && <span className="w-[70%] rounded-t-xs rounded-b-md bg-neg" style={{ height: `${(-flow[i] / flowMax) * 100}%` }} />}
                    </span>
                    <span className="text-[13px] text-muted">{monthName(m)}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </section>

      <History data={data} goal={goal} onEditMove={(move) => setSheet({ kind: "move", move })} onEditGoal={() => setSheet({ kind: "goal" })} />

      <Sheet open={sheet?.kind === "goal"} onClose={close} title="Editar meta">
        {sheet?.kind === "goal" && <GoalForm now={now} goal={goal} onDone={close} />}
      </Sheet>
      <Sheet open={sheet?.kind === "move"} onClose={close} title={sheet?.kind === "move" && sheet.move.cents < 0 ? "Editar retirada" : "Editar aporte"}>
        {sheet?.kind === "move" && <MoveEditForm key={sheet.move.id} move={sheet.move} now={now} onDone={close} />}
      </Sheet>
    </>
  );
}

function MoveForm({ goal, now }: { goal: Goal; now: number }) {
  const { notify } = useView();
  // usado várias vezes seguidas: valida só ao enviar, para o campo vazio depois de um aporte não acusar erro
  const form = useZodForm(moveSchema(now), { amount: "", month: monthIso(now) }, "onSubmit");
  const { control, handleSubmit, reset, formState: { isSubmitting } } = form;
  const send = (withdraw: boolean) => handleSubmit((v) => settle(form, addMove({ goalId: goal.id, ...v, withdraw }), () => {
    reset({ amount: "", month: v.month });
    notify(`${withdraw ? "Retirada" : "Aporte"} registrado em ${longMonth(monthIndex(v.month)).toLowerCase()}`);
  }));
  return (
    <form onSubmit={(e) => void send(false)(e)} noValidate className={panelCls} aria-labelledby="aporte-titulo">
      <h2 id="aporte-titulo">Registrar aporte ou retirada</h2>
      <MoneyInput control={control} name="amount" label="Valor (R$)" />
      <MonthInput control={control} name="month" label="Mês" />
      <div className="flex flex-wrap gap-2">
        <button className={btn.primary} disabled={isSubmitting}><Icon name="plus" />Aportar</button>
        <button type="button" className={cx(btn.base, "text-neg")} disabled={isSubmitting} onClick={(e) => void send(true)(e)}>Retirar</button>
      </div>
      <FormError form={form} />
      <p className="text-[13px] text-muted">Uma retirada nunca deixa o guardado negativo.</p>
    </form>
  );
}

/** Edita valor, mês e tipo de um aporte ou retirada. */
function MoveEditForm({ move, now, onDone }: { move: Move; now: number; onDone: () => void }) {
  const { notify } = useView();
  const form = useZodForm(moveEditSchema(now), { amount: maskMoney(String(Math.abs(move.cents))), month: monthIso(move.month), withdraw: move.cents < 0 });
  const { control, handleSubmit, formState: { isSubmitting } } = form;
  const kind = useController({ control, name: "withdraw" });
  const submit = handleSubmit((v) => settle(form, updateMove(move.id, v), () => { notify(v.withdraw ? "Retirada atualizada" : "Aporte atualizado"); onDone(); }));
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
      <Segmented label="Tipo" value={kind.field.value} onChange={kind.field.onChange} className="self-start"
        options={[{ value: false, label: "Aporte" }, { value: true, label: "Retirada" }]} />
      <MoneyInput control={control} name="amount" label="Valor (R$)" />
      <MonthInput control={control} name="month" label="Mês" />
      <p className="text-[13px] text-muted">Só até o mês atual. O guardado nunca fica negativo.</p>
      <FormError form={form} />
      <button className={cx(btn.primary, btn.block, "min-h-12 rounded-2xl")} disabled={isSubmitting}>{isSubmitting ? "Salvando…" : "Salvar alterações"}</button>
      <DeleteButton label={move.cents < 0 ? "Excluir a retirada" : "Excluir o aporte"} onDelete={() => deleteMove(move.id)} onDone={() => { notify(move.cents < 0 ? "Retirada excluída" : "Aporte excluído"); onDone(); }} />
    </form>
  );
}

function History({ data, goal, onEditMove, onEditGoal }: { data: AppData; goal: Goal; onEditMove: (m: Move) => void; onEditGoal: () => void }) {
  const { pending, error, run } = useAction();
  const moves = data.moves.filter((m) => m.goalId === goal.id).sort((a, b) => b.month - a.month || b.id - a.id);
  return (
    <section className={panelCls} aria-labelledby="historico">
      <h2 id="historico">Histórico</h2>
      {!moves.length && !goal.initial && <p className="text-muted">Nenhum aporte ainda.</p>}
      <ErrorText>{error}</ErrorText>
      <ul className="-my-2">
        {moves.map((m) => {
          const who = data.users.find((u) => u.id === m.userId)?.name;
          const what = m.cents < 0 ? "Retirada" : "Aporte";
          return (
            <ItemRow key={m.id} name={what} meta={<><span>{shortMonth(m.month)}</span><span>{who}</span></>} value={money(m.cents)} valueClass={m.cents < 0 ? "text-neg" : undefined}
              action={<>
                <button type="button" className={btn.edit} aria-label={`Editar ${what.toLowerCase()} de ${money(Math.abs(m.cents))}`} title={`Editar ${what.toLowerCase()}`} onClick={() => onEditMove(m)}><Icon name="edit" /></button>
                <span className="contents max-sm:hidden"><Confirm className={btn.quiet} label={`Excluir ${what.toLowerCase()} de ${money(Math.abs(m.cents))}`} confirm="Excluir?" disabled={pending} onConfirm={() => run(() => deleteMove(m.id))}><Icon name="trash" /></Confirm></span>
              </>} />
          );
        })}
        {goal.initial > 0 && (
          <ItemRow name="Já tínhamos" meta="Fica fora da média" value={money(goal.initial)}
            action={<>
              <button type="button" className={btn.edit} aria-label="Editar o valor inicial" title="Editar o valor inicial" onClick={onEditGoal}><Icon name="edit" /></button>
              <span className="contents max-sm:hidden"><Confirm className={btn.quiet} label="Excluir o valor inicial" confirm="Excluir?" disabled={pending} onConfirm={() => run(() => clearGoalInitial(goal.id))}><Icon name="trash" /></Confirm></span>
            </>} />
        )}
      </ul>
    </section>
  );
}
