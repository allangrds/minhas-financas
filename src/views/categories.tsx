"use client";

import { useEffect, useRef, useState } from "react";
import { FormError, settle, TextInput, useZodForm } from "@/components/form";
import { Icon } from "@/components/icon";
import { useView } from "@/components/shell";
import { btn, Confirm, cx, ErrorText, PanelHead, panelCls, Segmented, Switch, useAction } from "@/components/ui";
import { plural } from "@/domain/format";
import { categorySchema } from "@/domain/forms";
import { categoryUsage } from "@/domain/stats";
import type { AppData, Category, Kind } from "@/domain/types";
import { addCategory, deleteCategory, renameCategory, setCategoryEssential } from "@/server/actions";

/** Campo de cadastro: recebe o foco depois de uma exclusão, para ele não se perder. */
const ADD_FIELD = "nova-categoria";

export function Categories({ data }: { data: AppData }) {
  const [kind, setKind] = useState<Kind>("out");
  const usage = categoryUsage(data);
  const list = data.categories.filter((c) => c.type === kind);
  const count = (k: Kind) => data.categories.filter((c) => c.type === k).length;
  return (
    <section className={panelCls} aria-labelledby="categorias-titulo">
      <PanelHead id="categorias-titulo" title="Categorias" sub="Organize as categorias das entradas e das saídas. Só dá para excluir uma categoria que ainda não tem lançamentos.">
        <Segmented label="Tipo de categoria" value={kind} onChange={setKind} className="max-md:w-full"
          options={[{ value: "out", label: `Saídas (${count("out")})` }, { value: "in", label: `Entradas (${count("in")})` }]} />
      </PanelHead>
      {/* a chave zera o campo ao trocar de tipo */}
      <AddForm key={kind} kind={kind} names={list.map((c) => c.name)} />
      {kind === "out" && (
        <p className="flex items-center gap-2 text-sm text-muted"><Icon name="tag" className="size-[18px] flex-none" />As essenciais entram na conta de gastos essenciais da visão geral.</p>
      )}
      <ul data-tour="essenciais" className="-my-2">
        {list.map((c) => (
          <Row key={c.id} category={c} uses={usage.get(c.id) ?? 0} names={list.map((x) => x.name)} last={list.length === 1} />
        ))}
      </ul>
    </section>
  );
}

function AddForm({ kind, names }: { kind: Kind; names: string[] }) {
  const { notify } = useView();
  const form = useZodForm(categorySchema(names), { name: "" }, "onSubmit");
  const { control, handleSubmit, reset, formState: { isSubmitting } } = form;
  const submit = handleSubmit(({ name }) => settle(form, addCategory(kind, name), () => {
    reset({ name: "" });
    notify(`Categoria ${name} cadastrada`);
  }));
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-2">
      <div className="flex flex-wrap items-start gap-2">
        <TextInput id={ADD_FIELD} control={control} name="name" label={kind === "out" ? "Nova categoria de saída" : "Nova categoria de entrada"}
          className="flex-[1_1_240px]" maxLength={40} placeholder="Ex.: Farmácia…" />
        <button className={cx(btn.primary, "md:mt-[26px]")} disabled={isSubmitting}><Icon name="plus" />Cadastrar</button>
      </div>
      <FormError form={form} />
    </form>
  );
}

function Row({ category: c, uses, names, last }: { category: Category; uses: number; names: string[]; last: boolean }) {
  const { notify } = useView();
  const [editing, setEditing] = useState(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  const { pending, error, run } = useAction();
  const canDelete = uses === 0 && !last;
  const why = uses ? `${c.name} tem lançamentos e não pode ser excluída` : "Mantenha pelo menos uma categoria";

  // ao sair da edição, o foco volta ao botão de renomear
  useEffect(() => {
    if (wasEditing.current && !editing) editButton.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  return (
    <li className="flex min-h-16 flex-col justify-center gap-1 border-t border-line py-2 first:border-t-0">
      {editing ? (
        <RenameForm category={c} names={names} onDone={() => setEditing(false)} />
      ) : (
        <div className="flex items-center gap-2 max-sm:gap-1">
          <span className="flex min-w-0 flex-1 flex-col">
            <span id={`categoria-${c.id}`} className="truncate font-semibold" title={c.name}>{c.name}</span>
            <span className="text-[13px] text-muted">{uses ? plural(uses, "lançamento", "lançamentos") : "Sem lançamentos"}</span>
          </span>
          {c.type === "out" && (
            <Switch checked={c.essential} labelledBy={`categoria-${c.id}`} disabled={pending} compact
              onChange={() => run(() => setCategoryEssential(c.id, !c.essential), () => notify(c.essential ? `${c.name} deixou de ser essencial` : `${c.name} agora é essencial`))} />
          )}
          <button ref={editButton} type="button" className={cx(btn.ghost, btn.icon, "text-muted")} aria-label={`Renomear ${c.name}`} title="Renomear" onClick={() => setEditing(true)}>
            <Icon name="edit" />
          </button>
          {canDelete ? (
            <Confirm className={btn.quiet} label={`Excluir ${c.name}`} confirm="Excluir?" disabled={pending}
              onConfirm={() => run(() => deleteCategory(c.id), () => { notify(`Categoria ${c.name} excluída`); document.getElementById(ADD_FIELD)?.focus(); })}>
              <Icon name="trash" />
            </Confirm>
          ) : (
            // continua focável para explicar por que não exclui
            <button type="button" aria-disabled="true" className={cx(btn.quiet, "cursor-not-allowed opacity-40 hover:bg-transparent hover:text-muted")}
              aria-label={why} title={why} onClick={() => notify(why)}>
              <Icon name="trash" />
            </button>
          )}
        </div>
      )}
      <ErrorText>{error}</ErrorText>
    </li>
  );
}

function RenameForm({ category: c, names, onDone }: { category: Category; names: string[]; onDone: () => void }) {
  const { notify } = useView();
  const form = useZodForm(categorySchema(names, c.name), { name: c.name }, "onSubmit");
  const { control, handleSubmit, setFocus, formState: { isSubmitting } } = form;
  useEffect(() => setFocus("name", { shouldSelect: true }), [setFocus]);
  const formRef = useRef<HTMLFormElement>(null);
  // Esc em qualquer campo ou botão do formulário cancela a edição
  useEffect(() => {
    const node = formRef.current;
    if (!node) return;
    const cancel = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onDone(); } };
    node.addEventListener("keydown", cancel);
    return () => node.removeEventListener("keydown", cancel);
  }, [onDone]);
  const submit = handleSubmit(({ name }) => {
    if (name === c.name) { onDone(); return; }
    return settle(form, renameCategory(c.id, name), () => { notify(`${c.name} agora se chama ${name}`); onDone(); });
  });
  return (
    <form ref={formRef} onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-2">
      <div className="flex items-start gap-2">
        <TextInput control={control} name="name" label={`Novo nome de ${c.name}`} hideLabel className="flex-1" maxLength={40} />
        <button className={cx(btn.primary, "px-3.5")} disabled={isSubmitting}>Salvar</button>
        <button type="button" className={cx(btn.ghost, btn.icon)} aria-label="Cancelar" onClick={onDone}><Icon name="close" /></button>
      </div>
      <FormError form={form} />
    </form>
  );
}
