"use client";

import { useEffect, useRef, useState } from "react";
import { linePath, niceScale } from "@/domain/chart";
import { compact, money } from "@/domain/format";
import { cx } from "./ui";

export type Series = {
  label: string; color: string; values: (number | null)[];
  dash?: string; dots?: boolean; pointLabels?: boolean; ring?: boolean[]; hollow?: boolean; hideFromLegend?: boolean;
};

const AXIS = 56;

export function Legend({ series }: { series: Pick<Series, "label" | "color" | "dash">[] }) {
  return (
    <div className="flex flex-wrap gap-x-4.5 gap-y-2 text-[13px] text-muted">
      {series.map((s) => (
        <span key={s.label} className="inline-flex items-center gap-1.5">
          <span className="w-[18px] border-t-[3px]" style={{ borderColor: s.color, borderTopStyle: s.dash ? "dashed" : "solid" }} />{s.label}
        </span>
      ))}
    </div>
  );
}

export function LineChart({ labels, series, height = 260, minWidth = 600, selected, onSelect, describe }: {
  labels: string[]; series: Series[]; height?: number; minWidth?: number;
  selected?: number; onSelect?: (i: number) => void; describe: (i: number) => string;
}) {
  const all = series.flatMap((s) => s.values).filter((v): v is number => v !== null);
  const { lo, hi, ticks } = niceScale(Math.min(0, ...all), Math.max(0, ...all));
  const bottom = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
  const left = (i: number) => `${((i + 0.5) / labels.length) * 100}%`;
  // em telas estreitas o gráfico rola: começa mostrando o mês selecionado (ou o último com dado)
  const scroller = useRef<HTMLDivElement>(null);
  const lastData = Math.max(0, ...series.filter((s) => s.dots).map((s) => s.values.findLastIndex((v) => v !== null)));
  const focus = selected !== undefined && selected >= 0 ? selected : lastData;
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = AXIS + ((focus + 0.5) / labels.length) * (el.scrollWidth - AXIS) - el.clientWidth / 2;
  }, [focus, labels.length]);
  const legend = series.filter((s) => !s.hideFromLegend);
  // mês sob o mouse (ou com foco): mostra a linha vertical e a caixa com os valores
  // no celular não há "passar o mouse": o toque mostra a caixa, que fica até tocar fora do gráfico
  const [hover, setHover] = useState<number | null>(null);
  const plot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (hover === null) return;
    const away = (e: PointerEvent) => { if (!plot.current?.contains(e.target as Node)) setHover(null); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [hover]);
  const point = (i: number) => ({
    onPointerEnter: (e: React.PointerEvent) => { if (e.pointerType === "mouse") setHover(i); },
    onPointerLeave: (e: React.PointerEvent) => { if (e.pointerType === "mouse") setHover(null); },
    onPointerDown: () => setHover(i),
    onFocus: () => setHover(i),
    onBlur: (e: React.FocusEvent) => { if (!plot.current?.contains(e.relatedTarget as Node)) setHover(null); },
  });
  return (
    <>
      {legend.length > 0 && <Legend series={legend} />}
      <div className="overflow-x-auto scrollbar-none" ref={scroller}>
        <div className="pt-3.5" style={{ minWidth }}>
          <div className="flex">
            {/* eixo preso à esquerda enquanto o gráfico rola */}
            <div className="sticky left-0 z-[1] flex-none bg-surface/90 text-xs text-muted" style={{ height, width: AXIS }} aria-hidden="true">
              {ticks.map((t) => <span key={t} className="absolute right-1 translate-y-1/2 px-1" style={{ bottom: bottom(t) }}>{compact(t)}</span>)}
            </div>
            <div ref={plot} className="relative flex-1" style={{ height }} role={onSelect ? undefined : "img"} aria-label={onSelect ? undefined : labels.map((_, i) => describe(i)).join("; ")}>
              {ticks.map((t) => <div key={t} className="absolute inset-x-0 border-t border-grid" style={{ bottom: bottom(t) }} />)}
              <svg viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
                {series.map((s) => (
                  <path key={s.label} d={linePath(s.values, lo, hi)} fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash} vectorEffect="non-scaling-stroke" />
                ))}
              </svg>
              <div className="absolute inset-0 flex">
                {labels.map((label, i) => onSelect
                  ? <button key={label} type="button" aria-label={describe(i)} aria-pressed={i === selected} onClick={() => onSelect(i)} {...point(i)}
                      className={cx("min-w-0 flex-1 rounded-md hover:bg-brand/6", i === selected && "bg-brand/12")} />
                  : <span key={label} className="min-w-0 flex-1" {...point(i)} />)}
              </div>
              {series.filter((s) => s.dots).map((s) => s.values.map((v, i) => v === null ? null : (
                <span key={`${s.label}${i}`}>
                  <span className={cx("pointer-events-none absolute -translate-x-1/2 translate-y-1/2 rounded-full shadow-[0_0_0_2px_var(--color-surface)]", s.ring?.[i] ? "size-[15px] border-[3px] border-neg" : "size-[9px]")}
                    style={{ left: left(i), bottom: bottom(v), background: s.hollow ? "var(--color-surface)" : s.color, boxShadow: s.hollow ? `inset 0 0 0 2px ${s.color}` : undefined }} />
                  {s.pointLabels && <span className="pointer-events-none absolute -translate-x-1/2 -translate-y-[9px] text-[11px] font-semibold whitespace-nowrap" style={{ left: left(i), bottom: bottom(v) }}>{compact(v)}</span>}
                </span>
              )))}
              {hover !== null && (
                <>
                  <span className="pointer-events-none absolute inset-y-0 w-0 border-l border-dashed border-muted" style={{ left: left(hover) }} aria-hidden="true" />
                  <div aria-hidden="true"
                    className="glass-strong pointer-events-none absolute top-0 z-10 flex min-w-40 flex-col gap-1 rounded-xl px-3 py-2 text-[13px] shadow-lg"
                    // na metade direita a caixa abre para a esquerda, para não sair do gráfico
                    style={hover < labels.length / 2 ? { left: `calc(${left(hover)} + 10px)` } : { right: `calc(100% - ${left(hover)} + 10px)` }}>
                    <span className="font-semibold">{labels[hover]}</span>
                    {series.map((s) => s.values[hover] === null ? null : (
                      <span key={s.label} className="flex items-center justify-between gap-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-muted">
                          <span className="w-3 border-t-[3px]" style={{ borderColor: s.color, borderTopStyle: s.dash ? "dashed" : "solid" }} />
                          {s.label.replace(/\s*\(.*\)$/, "").split(":")[0]}
                        </span>
                        <span className="font-semibold">{money(s.values[hover]!)}</span>
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="flex pt-1.5 text-center text-xs text-muted" style={{ paddingLeft: AXIS }} aria-hidden="true">
            {labels.map((l) => <span key={l} className="min-w-0 flex-1">{l}</span>)}
          </div>
        </div>
      </div>
    </>
  );
}
