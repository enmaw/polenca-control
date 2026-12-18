import { addDays, parseDate } from "./dates";

export function friendlyDate(iso: string, today: string): string {
  const dayMonth = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" })
    .format(parseDate(iso)).toLocaleLowerCase("pt-BR");
  if (iso === today) return `hoje, ${dayMonth}`;
  if (iso === addDays(today, -1)) return `ontem, ${dayMonth}`;
  if (iso === addDays(today, 1)) return `amanhã, ${dayMonth}`;
  const weekdayName = new Intl.DateTimeFormat("pt-BR", { weekday: "long" })
    .format(parseDate(iso)).toLocaleLowerCase("pt-BR").replace("-feira", "");
  const year = iso.slice(0, 4) !== today.slice(0, 4) ? ` de ${iso.slice(0, 4)}` : "";
  return `${weekdayName}, ${dayMonth}${year}`;
}
