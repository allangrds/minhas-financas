import { sumOf } from "./stats";
import type { Goal, Move } from "./types";

export function goalInfo(goal: Goal, moves: Move[], now: number) {
  const own = moves.filter((m) => m.goalId === goal.id);
  const saved = goal.initial + sumOf(own);
  const past = own.filter((m) => m.month <= now);
  const first = past.length ? Math.min(...past.map((m) => m.month)) : now;
  const span = Math.max(1, Math.min(3, now - first + 1));
  const avg = sumOf(past.filter((m) => m.month > now - 3)) / span;
  const left = Math.max(0, goal.target - saved);
  const need = left === 0 ? 0 : avg > 0 ? Math.ceil(left / avg - 1e-9) : null;
  const monthsLeft = goal.due === null ? 0 : Math.max(0, goal.due - now);
  return {
    saved, avg: Math.round(avg), span, left, need,
    arrival: need ? now + need : null,
    required: Math.ceil(left / Math.max(1, monthsLeft)),
    pct: Math.max(0, Math.min(100, (saved / goal.target) * 100)),
  };
}

/** Total guardado ao fim de cada mês pedido. */
export function savedByMonth(goal: Pick<Goal, "id" | "initial">, moves: Move[], range: number[]) {
  const own = moves.filter((m) => m.goalId === goal.id);
  return range.map((month) => goal.initial + sumOf(own.filter((m) => m.month <= month)));
}
