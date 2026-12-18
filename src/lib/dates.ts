

export function todayStr(now = new Date()): string {
  return toDateStr(now);
}

export function hourNow(now = new Date()): number {
  return now.getHours();
}

export function hourMinuteNow(now = new Date()): string {
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export function msUntilNextDay(now = new Date()): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(0, next.getTime() - now.getTime());
}

export function greeting(now = new Date()): string {
  const h = hourNow(now);
  if (h < 6) return "Boa madrugada";
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

// meio-dia local: fuso não vira o dia
export function parseDate(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

export function toDateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDays(s: string, days: number): string {
  const d = parseDate(s);
  d.setDate(d.getDate() + days);
  return toDateStr(d);
}

export function weekday(s: string): number {
  return parseDate(s).getDay();
}

export function monthOf(s: string): string {
  return s.slice(0, 7);
}

/** "2026-02-31" tem cara de data, mas não existe: não passa. */
export function isDateStr(s: string | null | undefined): s is string {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const month = Number(s.slice(5, 7));
  const day = Number(s.slice(8));
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(s.slice(0, 7));
}

function sentenceCaseDate(text: string): string {
  return text.toLocaleLowerCase("pt-BR");
}

export function longDate(s: string): string {
  return sentenceCaseDate(new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parseDate(s)));
}

export function dayMonthYear(s: string): string {
  return sentenceCaseDate(new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parseDate(s)));
}

export function weekdayLong(s: string): string {
  return sentenceCaseDate(new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
  }).format(parseDate(s)));
}

export const WEEKDAY_SHORT = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export function weekdayShort(s: string): string {
  return WEEKDAY_SHORT[weekday(s)];
}

export function writtenDate(s: string, today = todayStr()): string {
  const dayMonth = sentenceCaseDate(new Intl.DateTimeFormat("pt-BR", {
    day: "numeric", month: "long",
  }).format(parseDate(s.slice(0, 10))));
  return s.slice(0, 4) === today.slice(0, 4) ? dayMonth : `${dayMonth} de ${s.slice(0, 4)}`;
}

export function shortDate(s: string): string {
  return writtenDate(s);
}

export function monthName(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return sentenceCaseDate(new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(
    new Date(y, m - 1, 1),
  ));
}

export function monthTitle(month: string, today = todayStr()): string {
  return month.slice(0, 4) === today.slice(0, 4)
    ? monthName(month).split(" de ")[0]
    : monthName(month);
}

export function weekTitle(first: string, last: string, today = todayStr()): string {
  if (first.slice(0, 7) === last.slice(0, 7)) {
    return `${Number(first.slice(8))}–${Number(last.slice(8))} de ${monthTitle(monthOf(first), today)}`;
  }
  return `${Number(first.slice(8))}/${Number(first.slice(5, 7))}–${Number(last.slice(8))}/${Number(last.slice(5, 7))}`;
}

export function weekStart(s: string): string {
  const wd = weekday(s);
  const diff = wd === 0 ? -6 : 1 - wd;
  return addDays(s, diff);
}

export function lastNDays(end: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(end, i - (n - 1)));
}

export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

export function brl(cents: number): string {
  return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

/** "45,90" | "1.234,56" | "1.000" (milhar) | "1000" | "R$ 50" → centavos */
export function parseMoneyToCents(raw: string): number | null {
  const cleaned = raw.replace(/R\$\s?/gi, "").trim();
  if (!cleaned) return null;
  // Number() solto aceitava "1e3", "0x10", "+50"
  if (!/^\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?$|^\d+(?:[.,]\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  let normalized: string;
  if (cleaned.includes(",")) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(\.\d{3})+$/.test(cleaned)) {
    /* pt-BR: "1.000" é milhar, não decimal */
    normalized = cleaned.replace(/\./g, "");
  } else {
    normalized = cleaned;
  }
  const value = Number(normalized);
  if (!Number.isFinite(value) || value < 0) return null;
  const cents = Math.round(value * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

export function addMonths(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function monthDiff(from: string, to: string): number {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm);
}
