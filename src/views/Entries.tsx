"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { LineChart } from "@/components/LineChart";
import { useView } from "@/components/Shell";
import { Sheet } from "@/components/Sheet";
import { useWatch } from "react-hook-form";
import { CategoryInput, FormError, MoneyInput, MonthInput, settle, SwitchInput, TextInput, useZodForm } from "@/components/form";
import { btn, Chips, Confirm, cx, DeleteButton, ErrorText, fieldsRow, ItemRow, numCls, PanelHead, panelCls, Switch, tagCls, useAction } from "@/components/ui";
import { isMonth, longMonth, maskMoney, money, monthIndex, monthIso, monthName, plural, shortMonth } from "@/domain/format";
import { entrySchema } from "@/domain/forms";
import { allItems, byPerson, effectiveSplit, filterByCategory, monthsFrom, monthTotals, splitByCard, sumOf } from "@/domain/stats";
import type { AppData, Entry, Item, Kind, Purchase } from "@/domain/types";
import { addEntry, deleteEntry, deletePurchase, setCategoryEssential, setEntryEffective, updateEntry } from "@/server/actions";
import { PurchaseForm } from "./Cards";
import { ImportSection } from "./ImportSection";

type SheetKind = { kind: "new" } | { kind: "edit"; entry: Entry } | { kind: "purchase"; purchase: Purchase } | { kind: "import" } | { kind: "categories" } | null;

export function Entries({ data, type }: { data: AppData; type: Kind }) {
  const { month, person } = useView();
  const [chosen, setChosen] = useState<number | null>(null);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const all = byPerson(allItems(data), person).filter((x) => x.type === type && x.month === month);
  const { ids, active, list } = filterByCategory(all, chosen);
  const { direct, cards } = splitByCard(list);
  const options = data.categories.filter((c) => ids.includes(c.id)).map((c) => ({ value: c.id, label: c.name }));
  const noun = type === "in" ? "entrada" : "saída";
  const title = type === "in" ? "Entradas" : "Saídas";
  const newLabel = `Nova ${noun}`;
  const openNew = () => setSheet({ kind: "new" });
  const close = () => setSheet(null);
  const edit = (x: Item) => setSheet(x.entryId
    ? { kind: "edit", entry: data.entries.find((e) => e.id === x.entryId)! }
    : { kind: "purchase", purchase: data.purchases.find((p) => p.id === x.purchaseId)! });
  const split = effectiveSplit(all, month);
  const editingCard = sheet?.kind === "purchase" ? data.cards.find((c) => c.id === sheet.purchase.cardId) : undefined;

  return (
    <>
      <section className={panelCls} aria-labelledby="lista-titulo">
        <PanelHead id="lista-titulo" title={`${title} de ${longMonth(month).toLowerCase()}`}
          sub={active === null ? plural(all.length, "lançamento", "lançamentos") : `${list.length} de ${plural(all.length, "lançamento", "lançamentos")}, filtrando por categoria. Total do mês: ${money(sumOf(all))}`}>
          <span className={cx(numCls, "text-[32px] leading-tight max-md:text-[28px]")}>{money(sumOf(list))}</span>
        </PanelHead>
        {type === "out" && all.length > 0 && (
          <dl className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" aria-label="Saídas do mês">
            <div className="flex flex-col rounded-xl bg-brand-soft px-3.5 py-2 sm:min-h-10 sm:flex-row sm:items-center sm:gap-2 sm:py-0">
              <dt className="text-[13px] text-muted sm:text-sm">Efetivado</dt><dd className="font-semibold">{money(split.done)}</dd>
            </div>
            <div className="flex flex-col rounded-xl border border-dashed border-line-strong px-3.5 py-2 sm:min-h-10 sm:flex-row sm:items-center sm:gap-2 sm:py-0">
              <dt className="text-[13px] text-muted sm:text-sm">Falta efetivar</dt>
              <dd className="font-semibold">{money(split.pending)}{split.pendingCount > 0 && <span className="ml-1.5 text-[13px] font-normal whitespace-nowrap text-muted max-sm:ml-0 max-sm:block">{plural(split.pendingCount, "saída", "saídas")}</span>}</dd>
            </div>
          </dl>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={cx(btn.primary, "max-md:hidden")} onClick={openNew}><Icon name="plus" />{newLabel}</button>
          {type === "out" && <button type="button" className={btn.base} onClick={() => setSheet({ kind: "import" })}><Icon name="upload" />Importar arquivo</button>}
          {type === "out" && <button type="button" className={btn.base} onClick={() => setSheet({ kind: "categories" })}><Icon name="tag" />Categorias essenciais</button>}
        </div>
        {options.length > 1 && (
          <Chips label="Filtrar por categoria" hideLabel options={[{ value: 0, label: "Todas" }, ...options]} value={active ?? 0} onChange={(id) => setChosen(id || null)} />
        )}
        {!all.length && (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line-strong/60 px-4 py-8 text-center text-muted">
            <span>Nada lançado neste mês.</span>
            <button type="button" className={btn.primary} onClick={openNew}><Icon name="plus" />{newLabel}</button>
          </div>
        )}
        {direct.length > 0 && <ul className="-my-2">{direct.map((x) => <Row key={`e${x.entryId}`} item={x} data={data} onEdit={edit} />)}</ul>}
        {cards.map((g) => (
          <details key={g.cardId} className="group/card rounded-2xl border border-line/80 bg-surface-2/50">
            <summary className="flex min-h-16 items-center gap-3 rounded-2xl px-3.5 py-2 hover:bg-ink/4">
              <span className="grid size-9 flex-none place-items-center rounded-xl bg-brand-soft text-brand"><Icon name="card" /></span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="line-clamp-2 font-semibold">{data.cards.find((c) => c.id === g.cardId)?.name}</span>
                <span className="text-[13px] text-muted">{plural(g.items.length, "compra nesta fatura", "compras nesta fatura")}</span>
              </span>
              <span className="font-semibold whitespace-nowrap">{money(g.cents)}</span>
              <Icon name="down" className="size-5 flex-none text-muted transition-transform group-open/card:rotate-180" />
            </summary>
            <ul className="px-3.5 pb-1">{g.items.map((x) => <Row key={`p${x.purchaseId}-${x.installment}`} item={x} data={data} onEdit={edit} />)}</ul>
          </details>
        ))}
      </section>

      {type === "in" && <RecentIncome data={data} />}

      {/* no celular, a ação principal fica sobre a barra de abas */}
      <button type="button" onClick={openNew}
        className={cx(btn.primary, "fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+96px)] z-20 min-h-13 rounded-full px-5 shadow-[0_12px_28px_-10px_var(--color-brand)] md:hidden")}>
        <Icon name="plus" />{newLabel}
      </button>

      <Sheet open={sheet?.kind === "new" || sheet?.kind === "edit"} onClose={close} title={sheet?.kind === "edit" ? `Editar ${noun}` : newLabel}>
        {(sheet?.kind === "new" || sheet?.kind === "edit") && (
          <EntryForm key={sheet.kind === "edit" ? sheet.entry.id : "nova"} data={data} type={type} entry={sheet.kind === "edit" ? sheet.entry : undefined} onDone={close} />
        )}
      </Sheet>
      {type === "out" && (
        <>
          <Sheet open={sheet?.kind === "purchase"} onClose={close} title="Editar compra">
            {sheet?.kind === "purchase" && editingCard && <PurchaseForm key={sheet.purchase.id} data={data} card={editingCard} purchase={sheet.purchase} onDone={close} />}
          </Sheet>
          <Sheet open={sheet?.kind === "import"} onClose={close} title="Importar gastos">
            <ImportSection data={data} />
          </Sheet>
          <Sheet open={sheet?.kind === "categories"} onClose={close} title="Categorias essenciais">
            <EssentialPicker data={data} />
          </Sheet>
        </>
      )}
    </>
  );
}

/** Linha das entradas do ano do mês aberto, de janeiro a dezembro. Tocar num ponto abre o mês. */
function RecentIncome({ data }: { data: AppData }) {
  const { month, setMonth, person } = useView();
  const now = monthIndex(data.today);
  const year = Math.floor(month / 12);
  const list = monthsFrom(year * 12, 12);
  // mês que ainda não chegou e não tem entrada fica sem ponto, em vez de parecer zero
  const values = monthTotals(byPerson(allItems(data), person), "in", list).map((v, i) => (list[i] > now && !v ? null : v));
  if (!values.some(Boolean)) return null;
  return (
    <section className={panelCls} aria-labelledby="ano-entradas">
      <PanelHead id="ano-entradas" title={`Quanto entrou em ${year}`} sub="Mês a mês. Toque num mês para abri-lo." />
      <LineChart labels={list.map(monthName)} height={220} minWidth={560}
        selected={list.indexOf(month)} onSelect={(i) => setMonth(list[i])}
        describe={(i) => `${longMonth(list[i])}: ${values[i] === null ? "sem lançamentos" : money(values[i])}`}
        series={[{ label: "Entradas", color: "var(--color-in)", values, dots: true, pointLabels: true, hideFromLegend: true }]} />
    </section>
  );
}

function Row({ item, data, onEdit }: { item: Item; data: AppData; onEdit: (x: Item) => void }) {
  const { notify } = useView();
  const { pending, error, run } = useAction();
  const category = data.categories.find((c) => c.id === item.categoryId)?.name;
  const who = data.users.find((u) => u.id === item.userId)?.name;
  const parcel = item.cardId && item.installments! > 1 ? `parcela ${item.installment} de ${item.installments}` : null;
  const planned = item.effective === false;
  const editLabel = item.entryId ? `Editar ${item.name}` : `Editar a compra ${item.name}`;
  const action = (
    <>
      <button type="button" className={btn.edit} aria-label={editLabel} title={editLabel} onClick={() => onEdit(item)}><Icon name="edit" /></button>
      {/* no celular, excluir fica no painel de edição, para caber o nome */}
      <span className="contents max-sm:hidden">{item.entryId
        ? <Confirm className={btn.quiet} label={`Excluir ${item.name}`} confirm="Excluir?" disabled={pending} onConfirm={() => run(() => deleteEntry(item.entryId!))}><Icon name="trash" /></Confirm>
        : <Confirm className={btn.quiet} label={`Excluir a compra ${item.name} e todas as parcelas`} confirm={item.installments! > 1 ? "Excluir todas?" : "Excluir?"} disabled={pending} onConfirm={() => run(() => deletePurchase(item.purchaseId!))}><Icon name="trash" /></Confirm>}</span>
    </>
  );
  // só saída lançada direto tem a marca; parcela de cartão já aconteceu
  const checkLabel = planned ? `Marcar ${item.name} como efetivada` : `${item.name}: efetivada. Tocar para voltar a planejada`;
  const lead = item.type === "out" && item.entryId ? (
    <button type="button" aria-pressed={!planned} aria-label={checkLabel} title={checkLabel} disabled={pending}
      onClick={() => run(() => setEntryEffective(item.entryId!, planned), () => notify(planned ? `${item.name} marcada como efetivada` : `${item.name} voltou a ser planejada`))}
      className="group/check -ml-1.5 inline-flex min-h-10 min-w-10 flex-none items-center justify-center rounded-xl hover:bg-ink/6 disabled:opacity-60">
      <span className="grid size-[26px] place-items-center rounded-full border-2 border-dashed border-line-strong text-transparent transition-colors group-aria-pressed/check:border-solid group-aria-pressed/check:border-brand group-aria-pressed/check:bg-brand group-aria-pressed/check:text-brand-ink">
        <Icon name="check" className="size-4" />
      </span>
    </button>
  ) : undefined;
  return (
    <ItemRow name={item.name} value={money(item.cents)} valueClass={planned ? "text-muted" : undefined} action={action} lead={lead}
      meta={<>{category && <span className={tagCls}>{category}</span>}<span>{who}</span>{parcel && <span>{parcel}</span>}
        {planned && <span className="inline-flex min-h-[22px] items-center rounded-md border border-dashed border-line-strong px-2 text-xs font-semibold">Planejada</span>}</>}>
      <ErrorText>{error}</ErrorText>
    </ItemRow>
  );
}

/** Liga e desliga "essencial" em cada categoria de saída. */
function EssentialPicker({ data }: { data: AppData }) {
  const { notify } = useView();
  const { pending, error, run } = useAction();
  const list = data.categories.filter((c) => c.type === "out");
  return (
    <div className="flex flex-col gap-4">
      <p className="text-muted">
        Os gastos nas categorias essenciais aparecem na visão geral do mês: quanto levam do limite de gastos e quanto sobra para o resto.
      </p>
      <ul className="-my-2">
        {list.map((c) => (
          <li key={c.id} className="flex min-h-14 items-center justify-between gap-3 border-t border-line py-2 first:border-t-0">
            <span id={`cat-${c.id}`} className="font-semibold">{c.name}</span>
            <Switch checked={c.essential} labelledBy={`cat-${c.id}`} disabled={pending} compact
              onChange={() => run(() => setCategoryEssential(c.id, !c.essential), () => notify(c.essential ? `${c.name} deixou de ser essencial` : `${c.name} agora é essencial`))} />
          </li>
        ))}
      </ul>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

/** Nova entrada ou saída; com `entry`, edita o lançamento (sem repetir). */
function EntryForm({ data, type, entry, onDone }: { data: AppData; type: Kind; entry?: Entry; onDone: () => void }) {
  const { month, setMonth, notify } = useView();
  const categories = data.categories.filter((c) => c.type === type);
  const now = monthIndex(data.today);
  const form = useZodForm(entrySchema, entry
    ? { name: entry.name, amount: maskMoney(String(entry.cents)), month: monthIso(entry.month), repeat: "1", categoryId: entry.categoryId, effective: entry.effective }
    // saída de mês que já passou provavelmente já aconteceu
    : { name: "", amount: "", month: monthIso(month), repeat: "1", categoryId: categories[0]?.id, effective: type === "out" && month < now });
  const { control, handleSubmit, setValue, getFieldState, formState: { isSubmitting } } = form;
  const [when, repeat] = useWatch({ control, name: ["month", "repeat"] });
  const times = Number(repeat);
  const first = isMonth(when) ? monthIndex(when) : null;
  const noun = type === "in" ? "entrada" : "saída";

  // ao lançar, a marca acompanha o mês escolhido até a pessoa mexer nela
  useEffect(() => {
    if (type === "out" && !entry && first !== null && !getFieldState("effective").isDirty) setValue("effective", first < now);
  }, [type, entry, first, now, getFieldState, setValue]);

  const submit = handleSubmit((v) => settle(form, entry
    ? updateEntry(entry.id, { name: v.name, cents: v.cents, month: v.month, categoryId: v.categoryId, effective: v.effective })
    : addEntry({ type, ...v }), () => {
    const start = monthIndex(v.month);
    setMonth(start);
    if (entry) notify(`${noun[0].toUpperCase()}${noun.slice(1)} atualizada`);
    else notify(v.repeat > 1
      ? `${v.repeat} ${noun}s lançadas, de ${shortMonth(start)} a ${shortMonth(start + v.repeat - 1)}`
      : `${noun[0].toUpperCase()}${noun.slice(1)} lançada em ${longMonth(start).toLowerCase()}`);
    onDone();
  }));

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <TextInput control={control} name="name" label="Nome" maxLength={80} placeholder={type === "in" ? "Ex.: Salário…" : "Ex.: Conta de luz…"} />
      <MoneyInput control={control} name="amount" label="Valor (R$)" />
      <div className={fieldsRow}>
        <MonthInput control={control} name="month" label="Mês" />
        {!entry && (
          <TextInput control={control} name="repeat" label="Repetir por quantos meses" inputMode="numeric" maxLength={2}
            hint={first !== null && Number.isInteger(times) && times > 1 && times <= 60 ? `De ${shortMonth(first)} até ${shortMonth(first + times - 1)}, com o mesmo valor em cada mês. Só o primeiro leva a marca de efetivada.` : undefined} />
        )}
      </div>
      <CategoryInput control={control} name="categoryId" type={type} categories={data.categories} />
      {type === "out" && <SwitchInput control={control} name="effective" label="Já foi efetivada" hint="Desligado, a saída fica como planejada até você marcar." text={["Sim", "Não"]} />}
      <FormError form={form} />
      <button className={cx(btn.primary, btn.block, "min-h-12 rounded-2xl")} disabled={isSubmitting}>{isSubmitting ? "Salvando…" : entry ? "Salvar alterações" : type === "in" ? "Lançar entrada" : "Lançar saída"}</button>
      {entry && <DeleteButton label={`Excluir ${noun}`} onDelete={() => deleteEntry(entry.id)} onDone={() => { notify(`${noun[0].toUpperCase()}${noun.slice(1)} excluída`); onDone(); }} />}
    </form>
  );
}
