"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Icon } from "./icon";
import { MONTH_OPTIONS } from "./months";
import { maskMoney } from "@/domain/format";
import { categorySchema } from "@/domain/forms";
import type { Category, Kind } from "@/domain/types";
import { addCategory, type Result } from "@/server/actions";

/* ===== Classes compartilhadas (Tailwind) ===== */
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const BTN = "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 font-semibold no-underline transition-colors disabled:cursor-progress disabled:opacity-60";
export const btn = {
  base: `${BTN} border border-line-strong/70 bg-surface/70 text-ink hover:border-muted hover:bg-surface`,
  primary: `${BTN} border border-brand bg-brand text-brand-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_6px_16px_-8px_var(--color-brand)] hover:border-brand-hover hover:bg-brand-hover`,
  ghost: `${BTN} border border-transparent bg-transparent text-ink hover:bg-ink/6`,
  danger: `${BTN} border border-transparent bg-transparent text-neg hover:bg-neg-soft`,
  /** botão de ícone discreto, para excluir item de lista */
  quiet: "inline-flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-xl px-2 text-sm font-semibold text-muted transition-colors hover:bg-neg-soft hover:text-neg",
  /** botão de ícone discreto, para editar item de lista */
  edit: "inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl px-2 text-muted transition-colors hover:bg-brand-soft hover:text-brand",
  icon: "min-w-11 px-2.5",
  block: "w-full",
};
export const panelCls = "glass flex min-w-0 flex-col gap-4 rounded-3xl p-5 max-md:rounded-[22px] max-md:p-4";
export const inputCls = "min-h-11 w-full rounded-xl border border-line-strong/80 bg-surface px-3 text-base font-normal text-ink placeholder:text-muted/80 hover:border-muted aria-invalid:border-neg aria-invalid:border-2";
export const fieldsRow = "flex flex-wrap items-end gap-3 [&>*]:min-w-0 [&>*]:flex-[1_1_180px]";
export const numCls = "font-display font-bold tracking-tight";
export const subCls = "mt-0.5 text-sm text-muted";
export const tagCls = "inline-flex min-h-[22px] items-center whitespace-nowrap rounded-md border border-line bg-surface-2/80 px-2 text-xs font-medium text-ink";
export const tableCls = cx(
  "w-full border-collapse text-sm",
  "[&_td]:whitespace-nowrap [&_td]:border-b [&_td]:border-line [&_td]:px-2 [&_td]:py-2 [&_td]:text-right",
  "[&_th]:whitespace-nowrap [&_th]:border-b [&_th]:border-line [&_th]:px-2 [&_th]:py-2 [&_th]:text-right",
  "[&_thead_th]:border-line-strong [&_thead_th]:font-medium [&_thead_th]:text-muted [&_tbody_th]:font-normal",
  "[&_tr>*:first-child]:sticky [&_tr>*:first-child]:left-0 [&_tr>*:first-child]:bg-surface [&_tr>*:first-child]:text-left",
);

/* ===== Peças de layout ===== */
/** Título de painel com descrição opcional e ações à direita. */
export function PanelHead({ title, sub, id, children }: { title: React.ReactNode; sub?: React.ReactNode; id?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div className="min-w-0 flex-[1_1_180px]">
        <h2 id={id}>{title}</h2>
        {sub && <p className={subCls}>{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function Notice({ tone, children }: { tone?: "ok" | "bad"; children: React.ReactNode }) {
  return <div className={cx("rounded-xl px-3.5 py-3 text-sm", tone === "ok" ? "bg-brand-soft" : tone === "bad" ? "bg-neg-soft" : "bg-surface-2/80")}>{children}</div>;
}

/** Barra de progresso; a largura vem de um valor de 0 a 100. */
export function Bar({ pct, tone = "brand", className }: { pct: number; tone?: "brand" | "out"; className?: string }) {
  return (
    <span className={cx("block h-2 overflow-hidden rounded-full bg-track", className)}>
      <span className={cx("block h-full rounded-full", tone === "out" ? "bg-out" : "bg-brand")} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </span>
  );
}

/** Linha de lista: nome, detalhes, valor e uma ação (ex.: excluir). */
export function ItemRow({ lead, name, meta, value, valueClass, action, children }: {
  lead?: React.ReactNode; name: string; meta?: React.ReactNode; value: React.ReactNode; valueClass?: string; action?: React.ReactNode; children?: React.ReactNode;
}) {
  return (
    <li className="flex min-h-14 items-center gap-3 border-t border-line py-2 first:border-t-0">
      {lead}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate font-semibold" title={name}>{name}</span>
        {meta && <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-muted">{meta}</span>}
        {children}
      </div>
      <span className={cx("whitespace-nowrap font-semibold", valueClass)}>{value}</span>
      {action}
    </li>
  );
}

/** Posição em rankings (1º, 2º…). */
export const Rank = ({ n }: { n: number }) => <span className="min-w-[2.2ch] text-right font-semibold text-muted">{n}º</span>;

/** Tabela recolhida: alternativa acessível aos gráficos, sem ocupar espaço. */
export function TableToggle({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <details className="group/table">
      <summary className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand">
        Ver tabela
        <span aria-hidden="true" className="size-[7px] -translate-y-0.5 rotate-45 border-r-2 border-b-2 border-current transition-transform group-open/table:translate-y-0.5 group-open/table:rotate-[225deg]" />
      </summary>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={label}>{children}</div>
    </details>
  );
}

/* ===== Ações e formulários ===== */
/** Executa uma Server Action guardando o estado de envio e a mensagem de erro. */
export function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  function run<T>(action: () => Promise<Result<T>>, onOk?: (data: T) => void) {
    start(async () => {
      const result = await action().catch(() => null);
      if (!result) { setError("Sem resposta do app. Confira a conexão e tente de novo."); return; }
      if (!result.ok) { setError(result.error); return; }
      setError("");
      onOk?.(result.data);
    });
  }
  return { pending, error, setError, run };
}

export const ErrorText = ({ children }: { children: React.ReactNode }) =>
  children ? <div className="text-sm text-neg" role="alert">{children}</div> : null;

export const Hint = ({ children, id }: { children: React.ReactNode; id?: string }) => <div id={id} className="text-[13px] text-muted">{children}</div>;

/** Erro de um campo. Fica ligado ao campo por aria-describedby, e o campo recebe o foco ao enviar. */
export const FieldError = ({ id, children }: { id: string; children?: React.ReactNode }) =>
  children ? <div id={id} className="text-[13px] font-medium text-neg">{children}</div> : null;

const describedBy = (id: string, error?: string, hint?: React.ReactNode) =>
  [error && `${id}-erro`, hint && `${id}-dica`].filter(Boolean).join(" ") || undefined;

type FieldProps = { label: string; hideLabel?: boolean; error?: string; hint?: React.ReactNode } & React.ComponentProps<"input">;

export function Field({ label, hideLabel, error, hint, className, id: given, ...props }: FieldProps) {
  const auto = useId();
  const id = given ?? auto;
  return (
    <div className={cx("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : "text-sm font-semibold"}>{label}</label>
      <input id={id} autoComplete="off" className={inputCls} aria-invalid={error ? true : undefined} aria-describedby={describedBy(id, error, hint)} {...props} />
      {hint && <Hint id={`${id}-dica`}>{hint}</Hint>}
      <FieldError id={`${id}-erro`}>{error}</FieldError>
    </div>
  );
}

/** Campo de valor em reais, com máscara. */
export const MoneyField = ({ onChange, ...props }: Omit<FieldProps, "onChange" | "value"> & { value: string; onChange: (v: string) => void }) => (
  <Field inputMode="numeric" placeholder="0,00" {...props} onChange={(e) => onChange(maskMoney(e.target.value))} />
);

/** Dois selects: o campo nativo type="month" não existe no Firefox nem no Safari do computador. */
export function MonthField({ label, value, onChange, onBlur, optional, error, ref }: {
  label: string; value: string; onChange: (v: string) => void; onBlur?: () => void; optional?: boolean; error?: string; ref?: React.Ref<HTMLSelectElement>;
}) {
  const id = useId();
  const [year, month] = value ? value.split("-") : ["", ""];
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 22 }, (_, i) => String(thisYear - 6 + i));
  if (year && !years.includes(year)) years.push(year);
  const set = (y: string, m: string) => onChange(y || m ? `${y || thisYear}-${m || "01"}` : "");
  const a11y = { "aria-invalid": error ? true : undefined, "aria-describedby": describedBy(id, error), onBlur };
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-semibold">{label}</legend>
      <span className="flex gap-1.5">
        <select ref={ref} className={inputCls} aria-label={`${label}: mês`} value={month} {...a11y} onChange={(e) => (e.target.value ? set(year, e.target.value) : onChange(""))}>
          {optional && <option value="">Mês</option>}
          {MONTH_OPTIONS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
        <select className={inputCls} aria-label={`${label}: ano`} value={year} {...a11y} onChange={(e) => (e.target.value ? set(e.target.value, month) : onChange(""))}>
          {optional && <option value="">Ano</option>}
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </span>
      <div className="mt-1.5"><FieldError id={`${id}-erro`}>{error}</FieldError></div>
    </fieldset>
  );
}

const chipCls = (on: boolean) => cx("inline-flex flex-none items-center rounded-full border transition-colors",
  on ? "border-ink bg-ink text-bg" : "border-line-strong/70 bg-surface/60 hover:border-muted");
const chipBtn = "min-h-10 min-w-10 rounded-full px-3.5";

/** Lista de opções em botões (ex.: categorias). Rola na horizontal quando não cabe. */
export function Chips<T extends string | number>({ label, options, value, onChange, hideLabel }: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; hideLabel?: boolean }) {
  return (
    <fieldset className="min-w-0">
      <legend className={hideLabel ? "sr-only" : "mb-1.5 text-sm font-semibold"}>{label}</legend>
      <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 py-0.5 scrollbar-none max-md:-mx-4 max-md:px-4">
        {options.map((o) => (
          <span key={o.value} className={chipCls(o.value === value)}>
            <button type="button" className={chipBtn} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
          </span>
        ))}
      </div>
    </fieldset>
  );
}

/** Escolha entre 2 ou 3 opções lado a lado (ex.: Este cartão / Todos). */
export function Segmented<T extends string | number | boolean | null>({ label, options, value, onChange, className }: {
  label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; className?: string;
}) {
  return (
    <div className={cx("inline-flex max-w-full gap-0.5 overflow-x-auto rounded-2xl border border-line/80 bg-ink/5 p-1 scrollbar-none", className)} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className="inline-flex min-h-9 flex-1 items-center justify-center whitespace-nowrap rounded-xl px-3.5 font-semibold text-muted transition-colors hover:text-ink aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-[0_1px_3px_rgb(0_0_0/0.12),inset_0_1px_0_var(--glass-highlight)]">
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Interruptor liga/desliga, com o estado em texto ao lado (o texto some no celular quando `compact`). */
export function Switch({ checked, onChange, labelledBy, label, disabled, compact }: {
  checked: boolean; onChange: () => void; labelledBy?: string; label?: string; disabled?: boolean; compact?: boolean;
}) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-labelledby={labelledBy} aria-label={label} disabled={disabled} onClick={onChange}
      className="group/switch inline-flex min-h-11 flex-none items-center gap-2.5 rounded-xl px-1 text-sm text-muted aria-checked:text-ink disabled:opacity-60">
      <span className={cx("min-w-[92px] text-right", compact && "max-sm:hidden")}>{checked ? "Essencial" : "Não essencial"}</span>
      <span className="relative h-7 w-12 rounded-full bg-line-strong/60 shadow-[inset_0_1px_2px_rgb(0_0_0/0.15)] transition-colors group-aria-checked/switch:bg-brand">
        <span className="absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.3)] transition-transform group-aria-checked/switch:translate-x-5" />
      </span>
    </button>
  );
}

/** Botão que só executa no segundo toque. */
export function Confirm({ children, confirm = "Confirmar", label, onConfirm, className = btn.danger, disabled }: {
  children: React.ReactNode; confirm?: string; label?: string; onConfirm: () => void; className?: string; disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  return (
    <button type="button" className={cx(className, armed && "bg-neg-soft px-3 text-neg")} disabled={disabled} aria-label={armed ? undefined : label} title={label}
      onBlur={() => setArmed(false)}
      onClick={(e) => {
        if (armed) { setArmed(false); onConfirm(); }
        else { setArmed(true); e.currentTarget.focus(); }
      }}>
      {armed ? confirm : children}
    </button>
  );
}

/** Excluir dentro do painel de edição (no celular, a lixeira sai da linha para caber o nome). */
export function DeleteButton({ label, confirm = "Confirmar exclusão", onDelete, onDone }: { label: string; confirm?: string; onDelete: () => Promise<Result<unknown>>; onDone: () => void }) {
  const { pending, error, run } = useAction();
  return (
    <>
      <Confirm className={cx(btn.danger, btn.block)} confirm={confirm} disabled={pending} onConfirm={() => run(onDelete, onDone)}>
        <Icon name="trash" />{label}
      </Confirm>
      <ErrorText>{error}</ErrorText>
    </>
  );
}

/** Categorias em botões, com cadastro rápido. Renomear e excluir ficam na tela Categorias. */
export function CategoryPicker({ type, categories, value, onChange, error, ref }: {
  type: Kind; categories: Category[]; value: number | undefined; onChange: (id: number) => void; error?: string; ref?: React.Ref<HTMLButtonElement>;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const { pending, error: serverError, run } = useAction();
  // no guia de primeiro acesso, sair para outra tela faria a pessoa perder o passo
  const inGuide = usePathname() === "/guia";
  const list = categories.filter((c) => c.type === type);
  function add() {
    const parsed = categorySchema(list.map((c) => c.name)).safeParse({ name });
    if (!parsed.success) { setNameError(parsed.error.issues[0].message); return; }
    setNameError("");
    run(() => addCategory(type, parsed.data.name), (created) => { onChange(created); setName(""); });
  }
  return (
    <fieldset className="min-w-0" aria-describedby={error ? `${id}-erro` : undefined}>
      <legend className="mb-1.5 text-sm font-semibold">Categoria</legend>
      <div className="flex flex-wrap gap-1.5">
        {list.map((c, i) => (
          <span key={c.id} className={chipCls(c.id === value)}>
            <button ref={i === 0 ? ref : undefined} type="button" className={chipBtn} aria-pressed={c.id === value} onClick={() => onChange(c.id)}>{c.name}</button>
          </span>
        ))}
      </div>
      <div className="mt-1.5"><FieldError id={`${id}-erro`}>{error}</FieldError></div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <input className={cx(inputCls, "w-auto flex-[1_1_180px]")} aria-label="Nova categoria" placeholder="Nova categoria…" value={name} maxLength={40}
          aria-invalid={nameError ? true : undefined} aria-describedby={nameError ? `${id}-nova` : undefined}
          onChange={(e) => { setName(e.target.value); setNameError(""); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
        <button type="button" className={btn.base} disabled={pending} onClick={add}>Cadastrar categoria</button>
      </div>
      <div className="mt-1.5"><FieldError id={`${id}-nova`}>{nameError || serverError}</FieldError></div>
      {!inGuide && <Link href="/categorias" className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-brand">Gerenciar categorias</Link>}
    </fieldset>
  );
}
