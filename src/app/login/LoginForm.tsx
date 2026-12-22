"use client";

import { useActionState, useEffect } from "react";
import { FormError, TextInput, useZodForm } from "@/components/form";
import { Logo } from "@/components/Icon";
import { btn, cx } from "@/components/ui";
import { loginSchema } from "@/domain/forms";
import { login } from "@/server/actions";

export function LoginForm() {
  // o envio continua sendo um <form action>, que é o caminho em que o redirect da ação leva à visão geral
  const [error, action, pending] = useActionState(login, null);
  const form = useZodForm(loginSchema, { username: "", password: "" });
  const { control, getValues, trigger, setError, setFocus, resetField } = form;

  useEffect(() => {
    if (!error || pending) return;
    resetField("password");
    setError("root.server", { message: error });
    setFocus("password");
  }, [error, pending, resetField, setError, setFocus]);

  return (
    <form action={action} noValidate className="glass-strong flex w-full max-w-[400px] flex-col gap-5 rounded-[28px] p-7 max-md:p-5"
      onSubmit={(e) => {
        // valida antes de chamar o servidor; com erro, mostra no campo e leva o foco até ele
        if (!loginSchema.safeParse(getValues()).success) { e.preventDefault(); void trigger(undefined, { shouldFocus: true }); }
      }}>
      <div>
        <h1 className="flex items-center gap-2.5 text-[26px]"><span className="size-9"><Logo /></span>Minhas finanças</h1>
        <p className="mt-2 text-muted">Entre com o seu usuário para ver as contas da casa.</p>
      </div>
      <TextInput control={control} name="username" label="Usuário" autoComplete="username" autoCapitalize="none" spellCheck={false} />
      <TextInput control={control} name="password" label="Senha" type="password" autoComplete="current-password" />
      <FormError form={form} />
      <button className={cx(btn.primary, btn.block, "min-h-12 rounded-2xl")} disabled={pending}>{pending ? "Entrando…" : "Entrar"}</button>
    </form>
  );
}
