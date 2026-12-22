export const MONTH_OPTIONS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"]
  .map((name, i) => [String(i + 1).padStart(2, "0"), name] as const);
