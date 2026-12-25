"use client";
// Tour das telas com driver.js. O que ele mostra está em src/domain/tour.ts.

import { driver } from "driver.js";
import "driver.js/dist/driver.css";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import { tourSteps } from "@/domain/tour";
import { finishTour } from "@/server/actions";

/** O alvo que está na tela: as abas, por exemplo, existem uma vez para o computador e outra para o celular. */
const visible = (target: string) =>
  [...document.querySelectorAll(`[data-tour="${target}"]`)].find((el) => el.getClientRects().length > 0);

/**
 * Devolve a função que abre o tour. Com `auto`, ele abre sozinho, uma única vez por pessoa:
 * assim que o primeiro balão aparece, fica salvo que ela já viu.
 */
export function useTour({ people, cards }: { people: number; cards: number }, auto: boolean) {
  const router = useRouter();
  const cancel = useRef<() => void>(undefined);

  const start = useCallback(() => {
    cancel.current?.();
    const steps = tourSteps({ people, cards });
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let recorded = false;
    // troca de aba quando o próximo balão é de outra; o driver.js espera o alvo aparecer
    const goTo = (index: number) => {
      const step = steps.at(index);
      if (index < 0 || !step) { tour.destroy(); return; }
      if (window.location.pathname !== step.route) router.push(step.route);
      tour.moveTo(index);
    };
    const tour = driver({
      steps: steps.map((s) => ({
        // enquanto a aba nova não carrega, o alvo ainda não existe
        element: () => visible(s.target) as Element,
        popover: { title: s.title, description: s.text },
      })),
      popoverClass: "tour",
      showProgress: true,
      progressText: "{{current}} de {{total}}",
      nextBtnText: "Próximo",
      prevBtnText: "Voltar",
      doneBtnText: "Concluir",
      closeBtnLabel: "Fechar o tour",
      overlayClickBehavior: "none",
      disableActiveInteraction: true,
      waitForElement: 5000,
      animate: !still,
      smoothScroll: !still,
      scrollIntoView: { block: "center" },
      onNextClick: () => goTo((tour.getActiveIndex() ?? 0) + 1),
      onPrevClick: () => goTo((tour.getActiveIndex() ?? 0) - 1),
      onHighlighted: () => { if (!recorded) { recorded = true; void finishTour(); } },
    });
    cancel.current = () => tour.destroy();
    if (window.location.pathname !== steps[0].route) router.push(steps[0].route);
    tour.drive();
  }, [people, cards, router]);

  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(start);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só na primeira vez: mudar os dados não reabre o tour
  }, [auto]);
  useEffect(() => () => cancel.current?.(), []);

  return start;
}
