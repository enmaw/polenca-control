import { addDays, parseDate, toDateStr, weekStart } from "./dates";
import type { AppData, FocusLog } from "./types";

export interface FocusStats {
  todayMinutes: number;
  todaySessions: number;
  weekMinutes: number;
  weekSessions: number;
  streakDays: number;
  recent: FocusLog[];
}

export function focusStats(data: Pick<AppData, "focusLogs">, today: string): FocusStats {
  const logs = [...data.focusLogs].sort(
    (a, b) => `${b.date}${b.createdAt}`.localeCompare(`${a.date}${a.createdAt}`),
  );
  const start = weekStart(today);
  const end = addDays(start, 6);
  const inWeek = logs.filter((l) => l.date >= start && l.date <= end);
  const days = new Set(logs.map((l) => l.date));
  let streakDays = 0;
  let cursor = days.has(today) ? today : addDays(today, -1);
  while (days.has(cursor)) {
    streakDays += 1;
    cursor = addDays(cursor, -1);
  }
  return {
    todayMinutes: logs.filter((l) => l.date === today).reduce((a, l) => a + l.minutes, 0),
    todaySessions: logs.filter((l) => l.date === today).length,
    weekMinutes: inWeek.reduce((a, l) => a + l.minutes, 0),
    weekSessions: inWeek.length,
    streakDays,
    recent: logs.slice(0, 8),
  };
}

export function focusGoalLabel(
  log: Pick<FocusLog, "goal" | "subjectId">,
  subjects: { id: string; name: string }[],
): string {
  const goal = log.goal?.trim();
  if (goal) return goal;
  return subjects.find((s) => s.id === log.subjectId)?.name ?? "Sessão de foco";
}

export type DayAddKind =
  | "compromisso"
  | "tarefa"
  | "lancamento"
  | "conta-fixa"
  | "estudo"
  | "nota"
  | "humor";

export type DayRelation = "past" | "today" | "future";

export function dayRelation(date: string, today: string): DayRelation {
  return date < today ? "past" : date > today ? "future" : "today";
}

/** Futuro só planeja (compromisso, tarefa, conta, estudo, nota):
 *  humor e lançamento já acontecido, não. */
export function dayAddKinds(date: string, today: string): DayAddKind[] {
  if (dayRelation(date, today) === "future") {
    return ["compromisso", "tarefa", "conta-fixa", "estudo", "nota"];
  }
  return ["compromisso", "tarefa", "lancamento", "conta-fixa", "estudo", "nota", "humor"];
}

export const HABIT_MILESTONES = [7, 14, 30, 60, 100, 365] as const;

export function habitMilestone(streak: number): number | null {
  return (HABIT_MILESTONES as readonly number[]).includes(streak) ? streak : null;
}

export function allHabitsDoneToday(input: {
  dueCount: number;
  doneCount: number;
  waterEnabled: boolean;
  waterDone: boolean;
}): boolean {
  if (input.dueCount === 0 && !input.waterEnabled) return false;
  if (input.doneCount < input.dueCount) return false;
  if (input.waterEnabled && !input.waterDone) return false;
  return true;
}

export interface DateCell {
  iso: string;
  day: number;
  inMonth: boolean;
}

export function monthGrid(month: string): DateCell[] {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1, 12);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(y, m - 1, 1 - offset, 12);
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return { iso: toDateStr(d), day: d.getDate(), inMonth: d.getMonth() === m - 1 };
  });
}

export { parseDate };
