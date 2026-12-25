"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/icon";
import { LimitControl, useLimit } from "@/components/limit_control";
import { useView } from "@/components/shell";
import { btn, cx, ErrorText, panelCls, useAction } from "@/components/ui";
import { money, monthIndex } from "@/domain/format";
import type { AppData } from "@/domain/types";
import { myIncome, STEPS, wizardSummary } from "@/domain/wizard";
import { must } from "@/domain/must";
import { finishOnboarding } from "@/server/actions";
import { CardForm } from "./cards";
import { Categories } from "./categories";
import { EntryForm } from "./entries";
import { GoalForm } from "./goals";

type StepId = (typeof STEPS)[number]["id"];

const INTRO: Record<StepId, string> = {
  "boas-vindas": "Em poucos passos o app fica com a cara da sua casa. Tudo é opcional e pode ser mudado depois nas abas.",
  limite: "Quanto da receita do mês pode ser gasto. O limite vale para a casa toda.",
  categorias: "Ajuste as categorias e marque como essenciais as contas que não dá para cortar.",
  cartoes: "Com o dia de fechamento e de vencimento, cada compra e parcela cai na fatura certa.",
  renda: "Lance o seu salário e outras entradas. O que se repete, como o salário, pode valer para todo mês.",
  meta: "Quer juntar para alguma coisa? Crie uma meta.",
  resumo: "Confira o que ficou configurado.",
};

export function Wizard({ data }: { data: AppData }) {
  const router = useRouter();
  const { setMonth } = useView();
  const [index, setIndex] = useState(0);
  const { pending, error, run } = useAction();
  const title = useRef<HTMLHeadingElement>(null);
  const step = must(STEPS[index]);
  const last = index === STEPS.length - 1;

  const go = (to: number) => {
    // um formulário pode ter mudado o mês; cada passo começa no mês atual
    setMonth(monthIndex(data.today));
    setIndex(to);
  };
  const finish = () => run(() => finishOnboarding(), () => router.push("/"));

  // ao trocar de passo, o foco vai para o título (leitor de tela e rolagem)
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) title.current?.focus();
    moved.current = true;
  }, [index]);

  return (
    <main className="mx-auto flex w-full max-w-[720px] flex-col gap-4 px-4 pt-5 pb-14 max-md:px-3">
      <header className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2.5 font-display font-bold"><span className="size-8"><Logo /></span>Minhas finanças</span>
        {!last && <button type="button" className={cx(btn.ghost, "text-muted")} disabled={pending} onClick={finish}>Pular o guia</button>}
      </header>

      <div>
        <p className="text-sm text-muted">Passo {index + 1} de {STEPS.length}</p>
        <progress className="h-1.5 w-full appearance-none overflow-hidden rounded-full bg-ink/10 [&::-moz-progress-bar]:bg-brand [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:bg-brand" max={STEPS.length} value={index + 1} aria-label="Andamento do guia" />
        <h1 ref={title} tabIndex={-1} className="mt-2 text-[26px] focus-visible:outline-none max-md:text-[22px]">{step.title}</h1>
        <p className="mt-1 text-muted">{INTRO[step.id]}</p>
      </div>

      <StepBody id={step.id} data={data} />

      <ErrorText>{error}</ErrorText>
      <div className="flex justify-between gap-3">
        {index > 0 ? <button type="button" className={btn.base} onClick={() => go(index - 1)}>Voltar</button> : <span />}
        {last
          ? <button type="button" className={btn.primary} disabled={pending} onClick={finish}>Concluir</button>
          : <button type="button" className={btn.primary} onClick={() => go(index + 1)}>Continuar</button>}
      </div>
    </main>
  );
}

function StepBody({ id, data }: { id: StepId; data: AppData }) {
  if (id === "limite") return <Limit data={data} />;
  if (id === "categorias") return <Categories data={data} />;
  if (id === "cartoes") return (
    <section className={panelCls}>
      <Registered label="Cartões já cadastrados" items={data.cards.map((c) => ({ id: c.id, name: c.name, detail: `fecha dia ${c.closeDay}, vence dia ${c.dueDay}` }))} />
      {/* a chave limpa o formulário depois de cadastrar */}
      <CardForm key={data.cards.length} cards={data.cards} card={null} onSaved={() => {}} />
    </section>
  );
  if (id === "renda") return <Income data={data} />;
  if (id === "meta") return (
    <section className={panelCls}>
      <Registered label="Metas já criadas" items={data.goals.map((g) => ({ id: g.id, name: g.name, detail: money(g.target) }))} />
      <GoalForm key={data.goals.length} now={monthIndex(data.today)} onDone={() => {}} />
    </section>
  );
  if (id === "resumo") return <Summary data={data} />;
  return null;
}

function Limit({ data }: { data: AppData }) {
  const limit = useLimit(data);
  return <section className={panelCls}><LimitControl {...limit} slider /></section>;
}

function Income({ data }: { data: AppData }) {
  const mine = myIncome(data);
  return (
    <section className={panelCls}>
      <Registered label="Suas entradas deste mês" items={mine.map((e) => ({ id: e.id, name: e.name, detail: money(e.cents) }))} />
      <EntryForm key={`${data.entries.length}-${data.recurring.length}`} data={data} type="in" onDone={() => {}} />
    </section>
  );
}

/** O que já existe, para ninguém cadastrar duas vezes. Editar e excluir ficam nas abas. */
function Registered({ label, items }: { label: string; items: { id: number; name: string; detail: string }[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h2 className="text-base">{label}</h2>
      <ul>
        {items.map((x) => (
          <li key={x.id} className="flex justify-between gap-3 border-b border-line py-2">
            <span className="min-w-0 truncate font-semibold" title={x.name}>{x.name}</span>
            <span className="flex-none text-muted">{x.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Summary({ data }: { data: AppData }) {
  const s = wizardSummary(data);
  const rows: [string, string][] = [
    ["Limite de gastos", `${s.limitPct}% da receita`],
    ["Categorias essenciais", String(s.essentials)],
    ["Cartões", String(s.cards)],
    ["Sua renda neste mês", money(s.income)],
    ["Metas", String(s.goals)],
  ];
  return (
    <dl className={panelCls}>
      {rows.map(([term, value]) => (
        <div key={term} className="flex justify-between gap-3 border-b border-line pb-2 last:border-b-0 last:pb-0">
          <dt className="text-muted">{term}</dt><dd className="font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
