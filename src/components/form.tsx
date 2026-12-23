"use client";
// Ligação dos campos com react-hook-form + zod. Os schemas ficam em src/domain/forms.ts (testados).

import { zodResolver } from "@hookform/resolvers/zod";
import { useController, useForm, type Control, type DefaultValues, type FieldPath, type FieldValues, type UseFormReturn } from "react-hook-form";
import type { z } from "zod";
import type { Category, Kind } from "@/domain/types";
import type { Result } from "@/server/actions";
import { CategoryPicker, Field, MoneyField, MonthField } from "./ui";

/**
 * Valida ao sair de cada campo e, ao enviar, leva o foco ao primeiro campo com erro.
 * Formulário de um campo só usa "onSubmit": o erro aparece ao enviar, não ao clicar fora do campo vazio.
 */
export function useZodForm<I extends FieldValues, O>(schema: z.ZodType<O, I>, defaultValues: DefaultValues<I>, mode: "onTouched" | "onSubmit" = "onTouched") {
  return useForm<I, unknown, O>({ resolver: zodResolver(schema), mode, reValidateMode: "onChange", defaultValues, shouldFocusError: true });
}

const NO_ANSWER = "Sem resposta do app. Confira a conexão e tente de novo.";

/** Chama a Server Action; se ela recusar, a mensagem aparece no formulário. */
export async function settle<T>(form: UseFormReturn<any, any, any>, call: Promise<Result<T>>, onOk: (data: T) => void) { // eslint-disable-line @typescript-eslint/no-explicit-any -- aceita qualquer formulário: o tipo dos campos não importa aqui
  const result = await call.catch(() => null);
  if (!result) {
    form.setError("root.server", { message: NO_ANSWER });
    return;
  }
  if (!result.ok) {
    form.setError("root.server", { message: result.error });
    return;
  }
  onOk(result.data);
}

/** Erro que veio do servidor (ex.: sem conexão, regra que só o banco conhece). */
export function FormError({ form }: { form: UseFormReturn<any, any, any> }) { // eslint-disable-line @typescript-eslint/no-explicit-any -- aceita qualquer formulário: só lê o erro geral
  // o tipo do react-hook-form diz que `server` sempre existe quando há `root`, o que não é verdade
  const root: Partial<Record<string, { message?: string }>> | undefined = form.formState.errors.root;
  const message = root?.server?.message;
  return message ? <div role="alert" className="rounded-xl bg-neg-soft px-3.5 py-3 text-sm font-medium text-neg">{message}</div> : null;
}

type Bound<T extends FieldValues> = { control: Control<T, any, any>; name: FieldPath<T> }; // eslint-disable-line @typescript-eslint/no-explicit-any -- o contexto e a saída do formulário variam

export function TextInput<T extends FieldValues>({ control, name, ...props }: Bound<T> & Omit<React.ComponentProps<typeof Field>, "name" | "value" | "onChange" | "onBlur" | "ref" | "error">) {
  const { field, fieldState } = useController({ control, name });
  return <Field {...props} {...field} value={field.value ?? ""} error={fieldState.error?.message} />;
}

export function MoneyInput<T extends FieldValues>({ control, name, label, hint }: Bound<T> & { label: string; hint?: React.ReactNode }) {
  const { field, fieldState } = useController({ control, name });
  return <MoneyField label={label} hint={hint} name={field.name} ref={(el) => field.ref(el)} value={field.value ?? ""} onChange={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} />;
}

export function MonthInput<T extends FieldValues>({ control, name, label, optional }: Bound<T> & { label: string; optional?: boolean }) {
  const { field, fieldState } = useController({ control, name });
  return <MonthField label={label} optional={optional} ref={(el) => field.ref(el)} value={field.value ?? ""} onChange={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} />;
}

export function CategoryInput<T extends FieldValues>({ control, name, type, categories }: Bound<T> & { type: Kind; categories: Category[] }) {
  const { field, fieldState } = useController({ control, name });
  return <CategoryPicker type={type} categories={categories} ref={(el) => field.ref(el)} value={field.value} onChange={field.onChange} error={fieldState.error?.message} />;
}
