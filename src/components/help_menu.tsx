"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { btn, cx } from "./ui";

const item = cx(btn.ghost, "justify-start text-ink");

/** Botão "Ajuda" do cabeçalho: rever o tour das telas ou a configuração inicial. */
export function HelpMenu({ onTour }: { onTour: () => void }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = () => { if (ref.current) ref.current.open = false; };
  // o <details> não fecha sozinho com Esc nem com um toque fora
  useEffect(() => {
    const outside = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) close(); };
    const escape = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("click", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("click", outside); document.removeEventListener("keydown", escape); };
  }, []);
  return (
    <details ref={ref} className="relative">
      <summary data-tour="ajuda" className={cx(btn.ghost, "min-h-10 cursor-pointer list-none rounded-full px-3 text-sm text-muted [&::-webkit-details-marker]:hidden")}>Ajuda</summary>
      <div className="absolute top-full right-0 z-40 mt-2 flex w-60 flex-col rounded-2xl border border-line bg-surface p-1.5 shadow-xl">
        <button type="button" className={item} onClick={() => { close(); onTour(); }}>Ver o tour</button>
        <Link href="/guia" className={item}>Rever a configuração</Link>
      </div>
    </details>
  );
}
