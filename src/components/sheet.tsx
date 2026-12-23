"use client";

import { useEffect, useId, useRef } from "react";
import { Icon } from "./icon";
import { btn, cx } from "./ui";

/**
 * Painel de vidro para formulários: lateral no computador, de baixo no celular.
 * Usa o <dialog> nativo, que já prende o foco, fecha no Esc, deixa o fundo inerte
 * e devolve o foco ao botão que o abriu. O conteúdo só existe enquanto está aberto,
 * então cada abertura começa com o formulário limpo.
 */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  // toque fora do painel (no fundo escurecido) fecha; pelo teclado, o <dialog> já fecha no Esc
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const closeOutside = (e: MouseEvent) => { if (e.target === dialog) onClose(); };
    dialog.addEventListener("click", closeOutside);
    return () => dialog.removeEventListener("click", closeOutside);
  }, [onClose]);
  return (
    <dialog ref={ref} aria-labelledby={titleId} onClose={onClose}
      className={cx(
        "glass-strong m-0 max-w-none flex-col overscroll-contain p-0 text-ink open:flex",
        "backdrop:bg-black/35 backdrop:backdrop-blur-[3px]",
        "max-md:mt-auto max-md:max-h-[92dvh] max-md:w-full max-md:rounded-t-[28px] max-md:open:animate-sheet-up",
        "md:ml-auto md:h-dvh md:max-h-dvh md:w-[min(520px,100vw)] md:rounded-l-[28px] md:open:animate-sheet-side",
      )}>
      <div className="flex items-center justify-between gap-3 border-b border-line/70 py-3 pr-3 pl-5">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className={cx(btn.ghost, btn.icon)} aria-label="Fechar" onClick={onClose}><Icon name="close" /></button>
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain p-5 max-md:px-4 max-md:pb-[calc(env(safe-area-inset-bottom)+20px)]">{open && children}</div>
    </dialog>
  );
}
