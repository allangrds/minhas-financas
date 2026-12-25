"use client";

import { useState } from "react";
import { useWatch } from "react-hook-form";
import { CategoryInput, FormError, MoneyInput, settle, TextInput, useZodForm } from "@/components/form";
import { Icon } from "@/components/icon";
import { InvoiceChart } from "@/components/invoice_chart";
import { LimitControl, useLimit } from "@/components/limit_control";
import { useView } from "@/components/shell";
import { Sheet } from "@/components/sheet";
import { btn, Confirm, cx, DeleteButton, ErrorText, fieldsRow, Hint, ItemRow, Notice, numCls, PanelHead, panelCls, Segmented, tagCls, useAction } from "@/components/ui";
import { firstInvoice, parcels, split } from "@/domain/cards";
import { isDate, longMonth, maskMoney, money, monthIndex, monthIso, parseMoney, plural } from "@/domain/format";
import { cardSchema, purchaseSchema } from "@/domain/forms";
import { allItems, byPerson, incomeOf, invoiceRows, monthsFrom, percent, sumOf } from "@/domain/stats";
import type { AppData, Card, Purchase } from "@/domain/types";
import { addPurchase, deleteCard, deletePurchase, saveCard, updatePurchase } from "@/server/actions";
import { must } from "@/domain/must";

type SheetState = { kind: "card"; card: Card | null } | { kind: "purchase"; purchase?: Purchase } | null;

export function Cards({ data }: { data: AppData }) {
  const { month, person } = useView();
  const [selected, setSelected] = useState<number | null>(null);
  const [sheet, setSheet] = useState<SheetState>(null);
  const card = data.cards.find((c) => c.id === selected) ?? data.cards.at(0);
  const all = byPerson(parcels(data.cards, data.purchases), person);
  const close = () => setSheet(null);

  return (
    <>
      <section className={panelCls} aria-labelledby="cartoes-titulo">
        <PanelHead id="cartoes-titulo" title="Cartões" sub={`Toque num cartão para ver a fatura de ${longMonth(month).toLowerCase()}.`}>
          <button type="button" data-tour="novo-cartao" className={btn.base} onClick={() => setSheet({ kind: "card", card: null })}><Icon name="plus" />Novo cartão</button>
        </PanelHead>
        {!data.cards.length && (
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line-strong/60 px-4 py-8 text-center text-muted">
            Cadastre um cartão para lançar compras e acompanhar as faturas.
          </div>
        )}
        {/* no celular os cartões rolam de lado */}
        <div role="group" aria-label="Escolher cartão"
          className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(220px,1fr))] max-md:-mx-4 max-md:flex max-md:overflow-x-auto max-md:px-4 max-md:pb-1 max-md:scrollbar-none max-md:[&>*]:w-[220px] max-md:[&>*]:flex-none">
          {data.cards.map((c) => (
            <button key={c.id} type="button" aria-pressed={c.id === card?.id} onClick={() => setSelected(c.id)}
              className="flex min-h-[118px] flex-col gap-1 rounded-[20px] border border-line bg-surface/55 p-4 text-left transition-colors hover:border-line-strong aria-pressed:border-2 aria-pressed:border-brand aria-pressed:bg-brand-soft/70">
              <span className="flex items-center gap-2 font-semibold"><Icon name="card" className="size-5 flex-none text-brand" />{c.name}</span>
              <span className="text-[13px] text-muted">Fecha dia {c.closeDay}, vence dia {c.dueDay}</span>
              <span className={cx(numCls, "mt-auto text-xl")}>{money(sumOf(all.filter((x) => x.cardId === c.id && x.month === month)))}</span>
            </button>
          ))}
        </div>
      </section>

      {card && <CardDetail key={card.id} data={data} card={card} onEdit={() => setSheet({ kind: "card", card })} onBuy={() => setSheet({ kind: "purchase" })}
        onEditPurchase={(purchase) => setSheet({ kind: "purchase", purchase })} />}

      <Sheet open={sheet?.kind === "card"} onClose={close} title={sheet?.kind === "card" && sheet.card ? "Editar cartão" : "Novo cartão"}>
        {sheet?.kind === "card" && <CardForm cards={data.cards} card={sheet.card} onSaved={(id) => { setSelected(id); close(); }} />}
      </Sheet>
      {card && (
        <Sheet open={sheet?.kind === "purchase"} onClose={close} title={sheet?.kind === "purchase" && sheet.purchase ? "Editar compra" : `Nova compra no ${card.name}`}>
          {sheet?.kind === "purchase" && <PurchaseForm key={sheet.purchase?.id ?? "nova"} data={data} card={card} purchase={sheet.purchase} onDone={close} />}
        </Sheet>
      )}
    </>
  );
}

export function CardForm({ cards, card, onSaved }: { cards: Card[]; card: Card | null; onSaved: (id: number) => void }) {
  const { month, notify } = useView();
  const form = useZodForm(cardSchema(cards, card?.id), { name: card?.name ?? "", closeDay: String(card?.closeDay ?? ""), dueDay: String(card?.dueDay ?? ""), initial: "" });
  const { control, handleSubmit, formState: { isSubmitting } } = form;
  const submit = handleSubmit((v) => settle(form,
    saveCard({ id: card?.id, name: v.name, closeDay: v.closeDay, dueDay: v.dueDay, initial: v.initial === undefined || card ? undefined : { cents: v.initial, month: monthIso(month) } }),
    (id) => { notify(card ? "Cartão salvo" : "Cartão cadastrado"); onSaved(id); }));
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
      <TextInput control={control} name="name" label="Nome do cartão" maxLength={40} placeholder="Ex.: Nubank…" />
      <div className={fieldsRow}>
        <TextInput control={control} name="closeDay" label="Dia em que a fatura fecha" inputMode="numeric" maxLength={2} />
        <TextInput control={control} name="dueDay" label="Dia do vencimento" inputMode="numeric" maxLength={2} />
      </div>
      {!card && <MoneyInput control={control} name="initial" label={`Valor já na fatura de ${longMonth(month).toLowerCase()} (opcional)`} />}
      {card && <Hint>Mudar os dias recalcula em que fatura cada compra deste cartão cai.</Hint>}
      <FormError form={form} />
      <button className={cx(btn.primary, btn.block, "min-h-12 rounded-2xl")} disabled={isSubmitting}>{isSubmitting ? "Salvando…" : card ? "Salvar alterações" : "Cadastrar cartão"}</button>
    </form>
  );
}

function CardDetail({ data, card, onEdit, onBuy, onEditPurchase }: { data: AppData; card: Card; onEdit: () => void; onBuy: () => void; onEditPurchase: (p: Purchase) => void }) {
  const { month, person } = useView();
  const limit = useLimit(data);
  const [scopeAll, setScopeAll] = useState(false);
  const now = monthIndex(data.today);
  const items = byPerson(allItems(data), person);
  const onCards = items.filter((x) => x.cardId);
  const mine = onCards.filter((x) => x.cardId === card.id);
  const invoice = mine.filter((x) => x.month === month);
  const total = sumOf(invoice);
  const income = incomeOf(items, month, now);
  const cap = Math.round((income.cents * limit.pct) / 100);
  const rows = invoiceRows({ items, invoiceItems: scopeAll ? onCards : mine, range: monthsFrom(month), pctOf: limit.pctOf, now });
  const count = data.purchases.filter((p) => p.cardId === card.id).length;
  const { pending, error, run } = useAction();

  return (
    <>
      <section data-tour="fatura" className={panelCls} aria-labelledby="fatura-titulo">
        <PanelHead id="fatura-titulo" title={card.name} sub={`Fecha dia ${card.closeDay} e vence dia ${card.dueDay}. Compra feita a partir do dia ${card.closeDay} vai para a fatura seguinte.`}>
          <div className="flex gap-1">
            <button type="button" className={btn.ghost} onClick={onEdit}><Icon name="edit" />Editar</button>
            <Confirm className={btn.danger} disabled={pending} label={`Excluir o cartão ${card.name}`}
              confirm={count ? `Excluir com ${plural(count, "compra", "compras")}?` : "Confirmar exclusão"} onConfirm={() => run(() => deleteCard(card.id))}>
              <Icon name="trash" />Excluir
            </Confirm>
          </div>
        </PanelHead>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-sm text-muted">Fatura de {longMonth(month).toLowerCase()}</div>
            <div className={cx(numCls, "text-[36px] leading-tight max-md:text-[30px]")}>{money(total)}</div>
            <div className="text-sm text-muted">Parcelas deste mês em diante: {money(sumOf(mine.filter((x) => x.month >= month)))}</div>
          </div>
          <button type="button" className={cx(btn.primary, "max-md:hidden")} onClick={onBuy}><Icon name="plus" />Nova compra</button>
        </div>
        <Notice tone={income.cents && total > cap ? "bad" : undefined}>
          {income.cents ? `Esta fatura é ${percent(total, income.cents)} da receita${income.estimated ? " estimada" : ""} do mês e ${percent(total, cap)} do limite de gastos (${money(cap)}).` : "Sem receita lançada para calcular o percentual."}
        </Notice>
        <ErrorText>{error}</ErrorText>
        {!invoice.length && <p className="text-muted">Nada nesta fatura. Use as setas no topo para ver outros meses.</p>}
        <ul className="-my-2">
          {invoice.map((x) => (
            <ItemRow key={`${x.purchaseId}-${x.installment}`} name={x.name} value={money(x.cents)}
              meta={<>
                <span className={tagCls}>{data.categories.find((c) => c.id === x.categoryId)?.name}</span>
                <span>{data.users.find((u) => u.id === x.userId)?.name}</span>
                <span>{(x.installments ?? 1) > 1 ? `parcela ${x.installment} de ${x.installments}` : "à vista"}</span>
              </>}
              action={<>
                <button type="button" className={btn.edit} aria-label={`Editar a compra ${x.name}`} title={`Editar a compra ${x.name}`}
                  onClick={() => onEditPurchase(must(data.purchases.find((p) => p.id === x.purchaseId)))}><Icon name="edit" /></button>
                <span className="contents max-sm:hidden"><Confirm className={btn.quiet} label={`Excluir a compra ${x.name} e todas as parcelas`} confirm={(x.installments ?? 1) > 1 ? "Excluir todas?" : "Excluir?"} disabled={pending} onConfirm={() => run(() => deletePurchase(must(x.purchaseId)))}><Icon name="trash" /></Confirm></span>
              </>} />
          ))}
        </ul>
      </section>

      {/* no celular, a ação principal fica sobre a barra de abas */}
      <button type="button" onClick={onBuy}
        className={cx(btn.primary, "fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+96px)] z-20 min-h-13 rounded-full px-5 shadow-[0_12px_28px_-10px_var(--color-brand)] md:hidden")}>
        <Icon name="plus" />Nova compra
      </button>

      <section className={panelCls} aria-labelledby="proximas">
        <PanelHead id="proximas" title="Próximas 12 faturas" sub={`A partir de ${longMonth(month).toLowerCase()}, comparadas com a receita e o limite de gastos.`}>
          <Segmented label="Cartões no gráfico" value={scopeAll} onChange={setScopeAll} options={[{ value: false, label: "Este cartão" }, { value: true, label: "Todos os cartões" }]} />
        </PanelHead>
        <LimitControl {...limit} />
        <InvoiceChart rows={rows} />
      </section>
    </>
  );
}

/** Nova compra ou, com `purchase`, edição dela (as parcelas são refeitas). */
export function PurchaseForm({ data, card, purchase, onDone }: { data: AppData; card: Card; purchase?: Purchase; onDone: () => void }) {
  const { setMonth, notify } = useView();
  const categories = data.categories.filter((c) => c.type === "out");
  const form = useZodForm(purchaseSchema, purchase
    ? { name: purchase.name, amount: maskMoney(String(purchase.cents)), date: purchase.date, installments: String(purchase.installments), categoryId: purchase.categoryId }
    : { name: "", amount: "", date: data.today, installments: "1", categoryId: categories[0]?.id });
  const { control, handleSubmit, formState: { isSubmitting } } = form;
  const [amount, date, count] = useWatch({ control, name: ["amount", "date", "installments"] });
  const cents = parseMoney(amount);
  const n = Number(count);
  const validN = /^\d+$/.test(count) && n >= 1 && n <= 48;
  const first = date && isDate(date) ? firstInvoice(card, date) : null;
  const preview = first === null || !validN ? "" :
    (cents ? (n > 1 ? `${n}x de ${money(split(cents, n)[1])}. ` : "À vista. ") : "") +
    (n > 1 ? `Primeira parcela na fatura de ${longMonth(first).toLowerCase()}, última em ${longMonth(first + n - 1).toLowerCase()}.` : `Cai na fatura de ${longMonth(first).toLowerCase()}.`);

  const submit = handleSubmit((v) => settle(form, purchase ? updatePurchase(purchase.id, v) : addPurchase({ cardId: card.id, ...v }), (month) => {
    const at = monthIndex(month);
    setMonth(at);
    notify(purchase ? `Compra atualizada: começa na fatura de ${longMonth(at).toLowerCase()}` : `Compra lançada na fatura de ${longMonth(at).toLowerCase()}`);
    onDone();
  }));

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-4">
      <TextInput control={control} name="name" label="Descrição" maxLength={80} placeholder="Ex.: Geladeira…" />
      <MoneyInput control={control} name="amount" label="Valor total (R$)" />
      <div className={fieldsRow}>
        <TextInput control={control} name="date" label="Data da compra" type="date" />
        <TextInput control={control} name="installments" label="Parcelas" inputMode="numeric" maxLength={2} />
      </div>
      <div aria-live="polite">{preview && <Notice>{preview}</Notice>}</div>
      <CategoryInput control={control} name="categoryId" type="out" categories={data.categories} />
      {purchase && <Hint>Mudar o valor, as parcelas ou a data refaz as parcelas em todas as faturas.</Hint>}
      <FormError form={form} />
      <button className={cx(btn.primary, btn.block, "min-h-12 rounded-2xl")} disabled={isSubmitting}>{isSubmitting ? "Salvando…" : purchase ? "Salvar alterações" : "Lançar compra"}</button>
      {purchase && <DeleteButton label={purchase.installments > 1 ? "Excluir a compra e todas as parcelas" : "Excluir a compra"}
        onDelete={() => deletePurchase(purchase.id)} onDone={() => { notify("Compra excluída"); onDone(); }} />}
    </form>
  );
}
