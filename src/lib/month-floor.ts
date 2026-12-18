import type { AppData } from "./types";
import { monthOf, todayStr } from "./dates";

export function earliestDataMonth(
  data: AppData,
  accountCreatedMonth?: string | null,
  currentMonth: string = monthOf(todayStr()),
): string {
  const months: string[] = [];
  const push = (value: string | null | undefined) => {
    if (!value) return;
    const month = value.slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(month)) months.push(month);
  };
  push(accountCreatedMonth);
  for (const t of data.transactions) push(t.date);
  for (const b of data.bills) push(b.startMonth);
  for (const c of data.checkins) push(c.date);
  for (const g of data.goals) push(g.month);
  for (const e of data.events) push(e.date);
  for (const t of data.tasks) push(t.dueDate);
  for (const h of data.habitLogs) push(h.date);
  for (const w of data.water) push(w.date);
  for (const f of data.focusLogs) push(f.date);
  for (const s of data.studyItems) push(s.date);
  const floor = months.length ? months.sort()[0] : currentMonth;
  return floor > currentMonth ? currentMonth : floor;
}

export function clampMonth(month: string, floor: string, _currentMonth?: string): string {
  return month < floor ? floor : month;
}
