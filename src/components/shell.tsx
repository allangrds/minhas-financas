"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useRef, useState } from "react";
import type { User } from "@/domain/types";
import { logout } from "@/server/actions";
import { HelpMenu } from "./help_menu";
import { Icon, Logo, type IconName } from "./icon";
import { useTour } from "./tour";
import { btn, cx, Segmented } from "./ui";
import { must } from "@/domain/must";

type View = { month: number; setMonth: (m: number) => void; person: number | null; setPerson: (p: number | null) => void; notify: (message: string) => void };
const ViewContext = createContext<View | null>(null);
export const useView = () => must(useContext(ViewContext), "useView fora do Shell.");

// [rota, nome, nome curto na barra do celular, ícone]
const TABS: [string, string, string, IconName][] = [
  ["/", "Visão geral", "Início", "home"], ["/entradas", "Entradas", "Entradas", "in"], ["/saidas", "Saídas", "Saídas", "out"],
  ["/categorias", "Categorias", "Categorias", "tag"], ["/cartoes", "Cartões", "Cartões", "card"], ["/metas", "Metas", "Metas", "goal"],
];
/** Telas que não dependem do mês escolhido. */
const NO_MONTH = ["/metas", "/categorias"];
const MONTHS = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const page = "mx-auto w-full max-w-page px-4 max-md:px-3";

/** Mês e pessoa escolhidos e o aviso flutuante: o que as telas precisam, com ou sem as abas. */
export function ViewProvider({ now, children }: { now: number; children: React.ReactNode }) {
  const [month, setMonth] = useState(now);
  const [person, setPerson] = useState<number | null>(null);
  const [toast, setToast] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const notify = (message: string) => {
    setToast(message);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 4000);
  };
  return (
    <ViewContext value={{ month, setMonth, person, setPerson, notify }}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-6 z-40 flex justify-center max-md:bottom-[calc(env(safe-area-inset-bottom)+92px)]">
        {toast && <span className="animate-sheet-up rounded-2xl bg-ink px-4 py-3 text-sm font-semibold text-bg shadow-xl">{toast}</span>}
      </div>
    </ViewContext>
  );
}

type ShellProps = {
  me: User; people: User[]; now: number; children: React.ReactNode;
  /** quantos cartões a casa tem, e se o tour das telas deve abrir sozinho */
  cards: number; autoTour: boolean;
};

export function Shell(props: ShellProps) {
  return <ViewProvider now={props.now}><Tabs {...props} /></ViewProvider>;
}

function Tabs({ me, people, now, cards, autoTour, children }: ShellProps) {
  const { month, setMonth, person, setPerson } = useView();
  const path = usePathname();
  const noMonth = NO_MONTH.includes(path);
  const startTour = useTour({ people: people.length, cards }, autoTour);
  return (
    <>
      <a href="#conteudo" className="glass-strong fixed top-[-60px] left-2 z-50 rounded-xl px-3 py-2 focus:top-2">Ir para o conteúdo</a>

      {/* cabeçalho de vidro: flutua no topo no computador */}
      <header className={cx(page, "relative z-30 pt-3 md:sticky md:top-0")}>
        <div className="glass-strong flex min-h-16 items-center gap-3 rounded-[22px] px-3 max-md:min-h-14 max-md:rounded-2xl">
          <Link href="/" className="mr-auto inline-flex items-center gap-2.5 rounded-xl px-1 font-display text-[19px] font-bold text-ink no-underline max-md:text-[17px]">
            <span className="size-8 max-md:size-7"><Logo /></span>Minhas finanças
          </Link>
          <nav aria-label="Seções" data-tour="abas" className="flex gap-0.5 max-md:hidden">
            {TABS.map(([href, label, , icon]) => (
              // entre 768 e 1280px os seis nomes não cabem: fica o ícone, com o nome para leitor de tela e na dica
              <Link key={href} href={href} aria-current={path === href ? "page" : undefined} title={label}
                className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-3.5 font-semibold text-muted no-underline transition-colors hover:bg-ink/6 hover:text-ink aria-[current=page]:bg-ink/9 aria-[current=page]:text-ink max-xl:px-2.5">
                <Icon name={icon} /><span className="max-xl:sr-only">{label}</span>
              </Link>
            ))}
          </nav>
          <HelpMenu onTour={startTour} />
          <form action={logout} className="ml-auto inline-flex items-center gap-2 text-sm text-muted">
            <span className="max-w-[16ch] truncate max-md:sr-only">{me.name}</span>
            <button className={cx(btn.base, "min-h-10 rounded-full px-3.5")}>Sair</button>
          </form>
        </div>
      </header>

      {!noMonth && (
        // no celular, a faixa do mês fica presa no topo; no computador, o cabeçalho é que fica
        <div className={cx(page, "z-20 pt-4 max-md:sticky max-md:top-0 max-md:pt-2")}>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 max-md:glass-strong max-md:rounded-2xl max-md:p-2">
            <div data-tour="mes" className="flex items-center gap-1 max-md:w-full max-md:justify-between">
              <button type="button" className={cx(btn.ghost, btn.icon)} aria-label="Mês anterior" onClick={() => setMonth(month - 1)}><Icon name="left" /></button>
              <h2 className="flex min-w-[210px] items-baseline justify-center gap-2 text-[28px] max-md:min-w-0 max-md:text-[22px]" aria-live="polite">
                {MONTHS[month % 12]} <span className="font-medium text-muted">{Math.floor(month / 12)}</span>
              </h2>
              <button type="button" className={cx(btn.ghost, btn.icon)} aria-label="Próximo mês" onClick={() => setMonth(month + 1)}><Icon name="right" /></button>
              {month !== now && <button type="button" className={cx(btn.ghost, "max-md:hidden")} onClick={() => setMonth(now)}>Mês atual</button>}
            </div>
            {people.length > 1 && (
              <div data-tour="pessoa" className="max-md:w-full">
                <Segmented label="Filtrar por pessoa" value={person} onChange={setPerson} className="max-md:w-full"
                  options={[{ value: null, label: "Todos" }, ...people.map((p) => ({ value: p.id, label: p.name }))]} />
              </div>
            )}
            {month !== now && <button type="button" className={cx(btn.base, "min-h-9 w-full md:hidden")} onClick={() => setMonth(now)}>Voltar para o mês atual</button>}
          </div>
        </div>
      )}

      <main id="conteudo" className={cx(page, "flex flex-col gap-5 pt-5 pb-14 max-md:gap-4 max-md:pt-4 max-md:pb-[calc(env(safe-area-inset-bottom)+170px)]")}>
        {children}
      </main>

      {/* barra de abas de vidro, flutuando sobre o conteúdo, só no celular */}
      <nav aria-label="Seções" data-tour="abas" className="glass-strong fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+10px)] z-30 flex rounded-[28px] p-1 md:hidden">
        {TABS.map(([href, , short, icon]) => (
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
            className="flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[20px] text-[10.5px] font-semibold tracking-tight text-muted no-underline aria-[current=page]:bg-brand/14 aria-[current=page]:text-brand">
            <Icon name={icon} className="size-6" /><span className="max-w-full truncate">{short}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
