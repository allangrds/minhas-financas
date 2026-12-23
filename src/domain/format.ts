// Dinheiro é sempre em centavos (inteiro). Mês é um índice: ano * 12 + mês (0–11).
const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const SHORT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const LONG = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

export const money = (cents: number) => brl.format(cents / 100);

export function compact(cents: number) {
  const a = Math.abs(cents) / 100;
  const text = a >= 1000 ? `${(a / 1000).toFixed(1).replace(".", ",").replace(",0", "")} mil` : String(Math.round(a));
  return (cents < 0 ? "−" : "") + text;
}

/** Aceita "1.234,56", "1234,56", "1234.56" e "R$ 10". Devolve centavos ou null se não for positivo. */
export function parseMoney(input: unknown): number | null {
  let t = String(input).replace(/R\$|\s/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  const v = Number(t);
  if (!t || !Number.isFinite(v)) return null;
  const cents = Math.round(v * 100);
  return cents > 0 && cents <= 100_000_000_000 ? cents : null;
}

export const isMonth = (s: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export function isDate(s: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDate() === d;
}
export const monthIndex = (s: string) => Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7)) - 1;
export const monthIso = (i: number) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
export const shortMonth = (i: number) => `${SHORT[i % 12]}/${String(Math.floor(i / 12)).slice(2)}`;
export const monthName = (i: number) => SHORT[i % 12];
export const longMonth = (i: number) => `${LONG[i % 12]} de ${Math.floor(i / 12)}`;
/** Mesmo nome, sem diferenciar maiúsculas nem espaços nas pontas; acento diferente conta como outro nome. */
export const sameName = (a: string, b: string) => a.trim().localeCompare(b.trim(), "pt-BR", { sensitivity: "accent" }) === 0;
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const months = (n: number) => plural(n, "mês", "meses");

/** Máscara de digitação: os algarismos entram pelos centavos ("123456" vira "1.234,56"). */
export function maskMoney(input: string): string {
  const digits = input.replace(/\D/g, "").replace(/^0+/, "").slice(0, 11);
  return digits ? (Number(digits) / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "";
}
