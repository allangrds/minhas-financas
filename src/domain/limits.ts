/** Mudança do limite de gastos: vale do mês `month` em diante, até a próxima mudança. */
export type LimitChange = { month: number; pct: number };

/** Percentual de limite de um mês: o da mudança mais recente até ele; sem nenhuma, o base. */
export function limitFor(base: number, changes: LimitChange[], month: number) {
  let found: LimitChange | undefined;
  for (const c of changes) if (c.month <= month && (!found || c.month > found.month)) found = c;
  return found ? found.pct : base;
}
