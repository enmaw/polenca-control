// revisão só no fechamento do período
import { daysInMonth, monthOf, weekStart, weekday } from "./dates";

export const REVISAO_HORA = 18;

export function semanaDesbloqueada(
  weekStartDate: string,
  today: string,
  hour: number,
): boolean {
  const ws = weekStart(weekStartDate);
  const atual = weekStart(today);
  if (ws < atual) return true;
  if (ws > atual) return false;
  return weekday(today) === 0 && hour >= REVISAO_HORA;
}

export function mesDesbloqueado(
  month: string,
  today: string,
  hour: number,
): boolean {
  const atual = monthOf(today);
  if (month < atual) return true;
  if (month > atual) return false;
  return Number(today.slice(8)) >= daysInMonth(month) && hour >= REVISAO_HORA;
}
