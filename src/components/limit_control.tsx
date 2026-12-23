"use client";

import { useRef, useState } from "react";
import { setLimitPct } from "@/server/actions";
import { limitSchema } from "@/domain/forms";
import { monthIso } from "@/domain/format";
import { limitFor, type LimitChange } from "@/domain/limits";
import { useView } from "./shell";
import { cx, ErrorText, FieldError, inputCls, useAction } from "./ui";

/**
 * O percentual é por mês e fica no banco (vale para o casal). Mudar no mês atual ou num futuro vale dali em diante;
 * num mês passado vale só para ele. Grava meio segundo depois da última mudança.
 */
export function useLimit(data: { limitPct: number; limitChanges: LimitChange[] }) {
  const { month } = useView();
  const saved = limitFor(data.limitPct, data.limitChanges, month);
  const [pct, setPct] = useState(saved);
  // quando o mês ou o valor salvo muda, o campo volta ao valor salvo (ajuste durante o render, sem efeito)
  const [synced, setSynced] = useState({ saved, month });
  if (synced.saved !== saved || synced.month !== month) {
    setSynced({ saved, month });
    setPct(saved);
  }
  const { error, run } = useAction();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const change = (raw: number) => {
    const value = Math.max(1, Math.min(200, Math.round(raw) || 1));
    setPct(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => run(() => setLimitPct(value, monthIso(month))), 500);
  };
  /** Limite de qualquer mês; o mês da tela já mostra o valor que acabou de ser digitado. */
  const pctOf = (m: number) => (m === month ? pct : limitFor(data.limitPct, data.limitChanges, m));
  return { pct, pctOf, change, error };
}

export function LimitControl({ pct, change, error, slider }: ReturnType<typeof useLimit> & { slider?: boolean }) {
  // enquanto digita, o campo pode ficar vazio ou inválido: mostra o motivo e só grava quando o valor é válido
  const [draft, setDraft] = useState<string | null>(null);
  const parsed = draft === null ? null : limitSchema.safeParse(draft);
  const invalid = parsed && !parsed.success ? parsed.error.issues[0].message : "";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <span className="font-semibold">Gastar até</span>
      {slider && <input type="range" aria-label="Percentual limite (controle deslizante)" min={10} max={120} step={5} value={pct} className="w-40 accent-brand" onChange={(e) => change(Number(e.target.value))} />}
      <span className="inline-flex items-center gap-2 text-sm text-muted">
        <input type="text" inputMode="numeric" name="limite" aria-label="Percentual limite" maxLength={3} value={draft ?? pct}
          aria-invalid={invalid ? true : undefined} aria-describedby={invalid ? "limite-erro" : undefined}
          className={cx(inputCls, "w-[90px]")}
          onChange={(e) => { const v = e.target.value; setDraft(v); const ok = limitSchema.safeParse(v); if (ok.success) change(ok.data); }}
          onBlur={() => setDraft(null)} />
        % da receita
      </span>
      <FieldError id="limite-erro">{invalid}</FieldError>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
