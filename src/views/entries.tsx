"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import { LineChart } from "@/components/line_chart";
import { useView } from "@/components/shell";
import { Sheet } from "@/components/sheet";
import { useWatch } from "react-hook-form";
import { CategoryInput, FormError, MoneyInput, MonthInput, settle, TextInput, useZodForm } from "@/components/form";
import { btn, Chips, Confirm, cx, DeleteButton, ErrorText, fieldsRow, Hint, ItemRow, numCls, PanelHead, panelCls, Segmented, Switch, tagCls, useAction } from "@/components/ui";
import { isMonth, longMonth, maskMoney, money, monthIndex, monthIso, monthName, plural, shortMonth } from "@/domain/format";
import { entrySchema } from "@/domain/forms";
import { allItems, byPerson, filterByCategory, monthsFrom, monthTotals, splitByCard, sumOf } from "@/domain/stats";
import type { AppData, Entry, Item, Kind, Purchase } from "@/domain/types";
import { addEntry, deleteEntry, deleteOccurrence, deletePurchase, makeRecurring, setCategoryEssential, updateEntry, updateOccurrence } from "@/server/actions";
import { PurchaseForm } from "./cards";
import { ImportSection } from "./import_section";
import { must } from "@/domain/must";

type SheetKind = { kind: "new" } | { kind: "edit"; entry: Entry } | { kind: "occurrence"; item: Item } | { kind: "purchase"; purchase: Purchase } | { kind: "import" } | { kind: "categories" } | null;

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
  const edit = (x: Item) => setSheet(x.recurrenceId ? { kind: "occurrence", item: x }
    : x.entryId ? { kind: "edit", entry: must(data.entries.find((e) => e.id === x.entryId)) }
      : { kind: "purchase", purchase: must(data.purchases.find((p) => p.id === x.purchaseId)) });
  const editingCard = sheet?.kind === "purchase" ? data.cards.find((c) => c.id === sheet.purchase.cardId) : undefined;

  return (
    <>
      <section className={panelCls} aria-labelledby="lista-titulo">
        <PanelHead id="lista-titulo" title={`${title} de ${longMonth(month).toLowerCase()}`}
          sub={active === null ? plural(all.length, "lançamento", "lançamentos") : `${list.length} de ${plural(all.length, "lançamento", "lançamentos")}, filtrando por categoria. Total do mês: ${money(sumOf(all))}`}>
          <span className={cx(numCls, "text-[32px] leading-tight max-md:text-[28px]")}>{money(sumOf(list))}</span>
        </PanelHead>
        <div className="flex flex-wrap gap-2">
          <button type="button" data-tour={type === "in" ? "nova-entrada" : "nova-saida"} className={cx(btn.primary, "max-md:hidden")} onClick={openNew}><Icon name="plus" />{newLabel}</button>
          {type === "out" && <button type="button" data-tour="importar" className={btn.base} onClick={() => setSheet({ kind: "import" })}><Icon name="upload" />Importar arquivo</button>}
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
        {direct.length > 0 && <ul className="-my-2">{direct.map((x) => <Row key={x.recurrenceId ? `r${x.recurrenceId}` : `e${x.entryId}`} item={x} data={data} onEdit={edit} />)}</ul>}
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
      <button type="button" data-tour={type === "in" ? "nova-entrada" : "nova-saida"} onClick={openNew}
        className={cx(btn.primary, "fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+96px)] z-20 min-h-13 rounded-full px-5 shadow-[0_12px_28px_-10px_var(--color-brand)] md:hidden")}>
        <Icon name="plus" />{newLabel}
      </button>

      <Sheet open={sheet?.kind === "occurrence"} onClose={close} title={`Editar ${noun}`}>
        {sheet?.kind === "occurrence" && <EntryForm key={`${sheet.item.recurrenceId}-${sheet.item.month}`} data={data} type={type} occurrence={sheet.item} onDone={close} />}
      </Sheet>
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
  const { pending, error, run } = useAction();
  const category = data.categories.find((c) => c.id === item.categoryId)?.name;
  const who = data.users.find((u) => u.id === item.userId)?.name;
  const parcel = item.cardId && (item.installments ?? 1) > 1 ? `parcela ${item.installment} de ${item.installments}` : null;
  const series = data.recurring.find((r) => r.id === item.recurrenceId);
  const repeats = series && (series.end === null ? "todo mês" : `todo mês até ${shortMonth(series.end)}`);
  const editLabel = item.purchaseId ? `Editar a compra ${item.name}` : `Editar ${item.name}`;
  const action = (
    <>
      <button type="button" className={btn.edit} aria-label={editLabel} title={editLabel} onClick={() => onEdit(item)}><Icon name="edit" /></button>
      {/* no celular, excluir fica no painel de edição, para caber o nome */}
      {/* conta recorrente exclui só pelo painel, onde se escolhe entre um mês e os seguintes */}
      {!series && <span className="contents max-sm:hidden">{item.entryId
        ? <Confirm className={btn.quiet} label={`Excluir ${item.name}`} confirm="Excluir?" disabled={pending} onConfirm={() => run(() => deleteEntry(must(item.entryId)))}><Icon name="trash" /></Confirm>
        : <Confirm className={btn.quiet} label={`Excluir a compra ${item.name} e todas as parcelas`} confirm={(item.installments ?? 1) > 1 ? "Excluir todas?" : "Excluir?"} disabled={pending} onConfirm={() => run(() => deletePurchase(must(item.purchaseId)))}><Icon name="trash" /></Confirm>}</span>}
    </>
  );
  return (
    <ItemRow name={item.name} value={money(item.cents)} action={action}
      meta={<>{category && <span className={tagCls}>{category}</span>}<span>{who}</span>{parcel && <span>{parcel}</span>}{repeats && <span>{repeats}</span>}</>}>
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

const REPEAT = [{ value: "none", label: "Não repete" }, { value: "forever", label: "Todo mês" }, { value: "count", label: "Por N meses" }] as const;

/**
 * Nova entrada ou saída. Com `entry`, edita um lançamento solto (que pode passar a se repetir);
 * com `occurrence`, edita um mês de uma conta recorrente, escolhendo se vale só para ele ou dali em diante.
 */
export function EntryForm({ data, type, entry, occurrence, onDone }: { data: AppData; type: Kind; entry?: Entry; occurrence?: Item; onDone: () => void }) {
  const { month, setMonth, notify } = useView();
  const categories = data.categories.filter((c) => c.type === type);
  const current = occurrence ?? entry;
  const form = useZodForm(entrySchema, {
    name: current?.name ?? "", amount: current ? maskMoney(String(current.cents)) : "", month: monthIso(current?.month ?? month),
    mode: "none", repeat: "12", categoryId: current ? current.categoryId : categories[0]?.id,
  });
  const { control, handleSubmit, setValue, formState: { isSubmitting } } = form;
  const [when, mode, repeat] = useWatch({ control, name: ["month", "mode", "repeat"] });
  const times = Number(repeat);
  const first = isMonth(when) ? monthIndex(when) : null;
  const noun = type === "in" ? "entrada" : "saída";
  const Noun = `${noun[0].toUpperCase()}${noun.slice(1)}`;
  const done = (message: string) => () => { notify(message); onDone(); };

  const submit = handleSubmit((v) => {
    const fields = { name: v.name, cents: v.cents, month: v.month, categoryId: v.categoryId };
    const call = !entry ? addEntry({ type, ...v })
      : v.repeat === 1 ? updateEntry(entry.id, fields)
        : makeRecurring(entry.id, { ...fields, repeat: v.repeat });
    return settle(form, call, () => {
      const start = monthIndex(v.month);
      setMonth(start);
      const from = longMonth(start).toLowerCase();
      done(v.repeat === null ? `${Noun} repete todo mês a partir de ${from}`
        : v.repeat > 1 ? `${Noun} repete de ${shortMonth(start)} a ${shortMonth(start + v.repeat - 1)}`
          : entry ? `${Noun} atualizada` : `${Noun} lançada em ${from}`)();
    });
  });
  const save = (scope: "one" | "forward") => handleSubmit((v) => {
    const { recurrenceId, month: at } = must(occurrence);
    return settle(form, updateOccurrence({ id: must(recurrenceId), month: monthIso(at) }, { name: v.name, cents: v.cents, categoryId: v.categoryId }, scope),
      done(scope === "one" ? `${Noun} atualizada só em ${longMonth(at).toLowerCase()}` : `${Noun} atualizada de ${longMonth(at).toLowerCase()} em diante`));
  });
  const remove = (scope: "one" | "forward") => () => deleteOccurrence({ id: must(occurrence?.recurrenceId), month: monthIso(must(occurrence).month) }, scope);

  const repeatHint = mode === "forever" ? "Sem data para acabar. Se o valor mudar, dá para ajustar dali em diante."
    : mode === "count" && first !== null && Number.isInteger(times) && times > 1 && times <= 60 ? `De ${shortMonth(first)} até ${shortMonth(first + times - 1)}.` : null;

  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!occurrence) void submit(e); }} noValidate className="flex flex-col gap-4">
      {occurrence && <Hint>Esta conta se repete todo mês. Você está em {longMonth(occurrence.month).toLowerCase()}; os meses anteriores não mudam.</Hint>}
      <TextInput control={control} name="name" label="Nome" maxLength={80} placeholder={type === "in" ? "Ex.: Salário…" : "Ex.: Conta de luz…"} />
      <MoneyInput control={control} name="amount" label="Valor (R$)" />
      {!occurrence && (
        <>
          <MonthInput control={control} name="month" label="Mês" />
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold" aria-hidden="true">Repetição</span>
            <Segmented label="Repetição" options={[...REPEAT]} value={mode} onChange={(v) => setValue("mode", v)} className="self-start max-md:self-stretch" />
            {mode === "count" && <TextInput control={control} name="repeat" label="Quantos meses" inputMode="numeric" maxLength={2} />}
            {repeatHint && <Hint>{repeatHint}</Hint>}
            {entry && mode !== "none" && <Hint>Se os meses seguintes já foram lançados um a um, exclua-os para não contar em dobro.</Hint>}
          </div>
        </>
      )}
      <CategoryInput control={control} name="categoryId" type={type} categories={data.categories} />
      <FormError form={form} />
      {occurrence ? (
        <>
          <div className={fieldsRow}>
            <button type="button" className={cx(btn.base, "min-h-12 rounded-2xl")} disabled={isSubmitting} onClick={() => void save("one")()}>Salvar só este mês</button>
            <button type="button" className={cx(btn.primary, "min-h-12 rounded-2xl")} disabled={isSubmitting} onClick={() => void save("forward")()}>Salvar deste mês em diante</button>
          </div>
          <DeleteButton label="Excluir só este mês" onDelete={remove("one")} onDone={done(`${Noun} excluída só em ${longMonth(occurrence.month).toLowerCase()}`)} />
          <DeleteButton label="Excluir deste mês em diante" onDelete={remove("forward")} onDone={done(`${Noun} encerrada`)} />
        </>
      ) : (
        <>
          <button className={cx(btn.primary, btn.block, "min-h-12 rounded-2xl")} disabled={isSubmitting}>{isSubmitting ? "Salvando…" : entry ? "Salvar alterações" : type === "in" ? "Lançar entrada" : "Lançar saída"}</button>
          {entry && <DeleteButton label={`Excluir ${noun}`} onDelete={() => deleteEntry(entry.id)} onDone={done(`${Noun} excluída`)} />}
        </>
      )}
    </form>
  );
}
