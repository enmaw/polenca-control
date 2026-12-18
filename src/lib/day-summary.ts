import { monthOf } from "./dates";
import { billsForMonth } from "./stats";
import { countsAsExpense } from "./fatura-cartao";
import type {
  AppData,
  Checkin,
  Goal,
  Habit,
  Project,
  StudyItem,
  Task,
  Transaction,
} from "./types";
import { calendarEntries, type CalendarEntry, type CalendarKind } from "./v4";

export type VisibleCalendarKind = Exclude<CalendarKind, "divida">;
export type VisibleCalendarEntry = Omit<CalendarEntry, "kind"> & {
  kind: VisibleCalendarKind;
};

export function visibleCalendarEntries(
  data: AppData,
  from: string,
  to: string,
): VisibleCalendarEntry[] {
  const m = data.settings.modules;
  return calendarEntries(data, from, to).filter((e) => {
    if ((e.kind as string) === "divida") return false;
    if (e.kind === "conta") return m.financas;
    if (e.kind === "estudo") return m.estudos;
    if (e.kind === "projeto") return m.projetos;
    return true;
  }) as VisibleCalendarEntry[];
}

export interface DayBill {
  billId: string;
  name: string;
  category: string;
  amountCents: number;
  direction: "gasto" | "entrada";
  paid: boolean;
  kind: "fixa" | "assinatura" | "parcela";
  installment: number | null;
  installmentsTotal: number | null;
}

export interface DayStudyItem {
  item: StudyItem;
  subjectName: string | null;
}

export interface DayHabit {
  habit: Habit;
  done: boolean;
}

export interface DaySummary {
  date: string;
  events: VisibleCalendarEntry[];
  tasks: Task[];
  bills: DayBill[];
  transactions: Transaction[];
  incomeCents: number;
  expenseCents: number;
  balanceCents: number;
  billsToPayCents: number;
  billsToReceiveCents: number;
  studyItems: DayStudyItem[];
  focusMinutes: number;
  focusSessions: { id: string; goal: string; minutes: number; studyItemId: string | null }[];
  focusBySubject: { subjectId: string | null; subjectName: string | null; minutes: number }[];
  habits: DayHabit[];
  water: { enabled: boolean; cups: number; goal: number };
  checkin: Checkin | null;
  goalDeadlines: Goal[];
  projectDeadlines: Project[];
  totalItems: number;
}

export function waterEnabledFor(data: AppData): boolean {
  const flag = (data.settings as { waterEnabled?: boolean }).waterEnabled;
  if (typeof flag === "boolean") return flag;
  return data.water.some((w) => w.cups > 0);
}

function byTimeThenTitle<T extends { time?: string | null; dueTime?: string | null; title: string }>(
  a: T,
  b: T,
): number {
  const ta = a.time ?? a.dueTime ?? null;
  const tb = b.time ?? b.dueTime ?? null;
  if (ta && tb) return ta.localeCompare(tb) || a.title.localeCompare(b.title);
  if (ta) return -1;
  if (tb) return 1;
  return a.title.localeCompare(b.title);
}

export function daySummary(data: AppData, date: string): DaySummary {
  const m = data.settings.modules;
  const entries = visibleCalendarEntries(data, date, date);
  const events = entries
    .filter((e) => e.kind === "evento")
    .sort(byTimeThenTitle);

  const tasks = data.tasks
    .filter((t) => t.dueDate === date)
    .sort((a, b) =>
      byTimeThenTitle(
        { dueTime: a.dueTime, title: a.title },
        { dueTime: b.dueTime, title: b.title },
      ),
    );

  const bills: DayBill[] = (m.financas ? billsForMonth(data, monthOf(date)) : [])
    .filter((b) => b.dueDate === date)
    .map((b) => ({
      billId: b.billId,
      name: b.name,
      category: data.bills.find((x) => x.id === b.billId)?.category ?? "Moradia",
      amountCents: b.amountCents,
      direction: b.direction,
      paid: b.paid,
      kind: b.kind,
      installment: b.installment,
      installmentsTotal: b.installmentsTotal,
    }))
    .sort((a, b) => b.amountCents - a.amountCents || a.name.localeCompare(b.name));

  const transactions = (m.financas ? data.transactions : [])
    .filter((t) => t.date === date)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const incomeCents = transactions
    .filter((t) => t.kind === "entrada")
    .reduce((sum, t) => sum + t.amountCents, 0);
  const expenseCents = transactions
    .filter(countsAsExpense)
    .reduce((sum, t) => sum + t.amountCents, 0);

  const studyItems: DayStudyItem[] = (m.estudos ? data.studyItems : [])
    .filter((i) => i.date === date)
    .map((item) => ({
      item,
      subjectName: data.subjects.find((s) => s.id === item.subjectId)?.name ?? null,
    }))
    .sort((a, b) => byTimeThenTitle(a.item, b.item));

  const focusLogs = m.estudos ? data.focusLogs.filter((f) => f.date === date) : [];
  const focusMinutes = focusLogs.reduce((sum, f) => sum + f.minutes, 0);
  const focusMap = new Map<string | null, number>();
  for (const f of focusLogs) {
    focusMap.set(f.subjectId, (focusMap.get(f.subjectId) ?? 0) + f.minutes);
  }
  const focusBySubject = [...focusMap.entries()]
    .map(([subjectId, minutes]) => ({
      subjectId,
      subjectName: subjectId
        ? (data.subjects.find((s) => s.id === subjectId)?.name ?? null)
        : null,
      minutes,
    }))
    .sort((a, b) => b.minutes - a.minutes);

  const habits: DayHabit[] = data.habits.map((habit) => ({
    habit,
    done: data.habitLogs.some((l) => l.habitId === habit.id && l.date === date),
  }));

  const goalDeadlines = data.goals.filter(
    (g) => !g.archivedAt && g.deadline === date,
  );
  const projectDeadlines = (m.projetos ? data.projects : []).filter(
    (p) => p.status !== "concluido" && p.deadline === date,
  );

  return {
    date,
    events,
    tasks,
    bills,
    transactions,
    incomeCents,
    expenseCents,
    balanceCents: incomeCents - expenseCents,
    billsToPayCents: bills
      .filter((b) => b.direction === "gasto" && !b.paid)
      .reduce((sum, b) => sum + b.amountCents, 0),
    billsToReceiveCents: bills
      .filter((b) => b.direction === "entrada" && !b.paid)
      .reduce((sum, b) => sum + b.amountCents, 0),
    studyItems,
    focusMinutes,
    focusSessions: focusLogs.map((f) => ({
      id: f.id,
      goal: f.goal?.trim() || data.studyItems.find((i) => i.id === f.studyItemId)?.title || "Sessão de foco",
      minutes: f.minutes,
      studyItemId: f.studyItemId ?? null,
    })),
    focusBySubject,
    habits,
    water: {
      enabled: waterEnabledFor(data),
      cups: data.water.find((w) => w.date === date)?.cups ?? 0,
      goal: data.settings.waterGoal > 0 ? data.settings.waterGoal : 8,
    },
    checkin: data.settings.modules.humor
      ? data.checkins.find((c) => c.date === date) ?? null
      : null,
    goalDeadlines,
    projectDeadlines,
    totalItems:
      events.length +
      tasks.length +
      bills.length +
      transactions.length +
      studyItems.length +
      goalDeadlines.length +
      projectDeadlines.length,
  };
}

export interface DaySheetVisibility {
  agenda: boolean;
  bills: boolean;
  transactions: boolean;
  study: boolean;
  deadlines: boolean;
  focus: boolean;
  habits: boolean;
    water: boolean;
  mood: boolean;
  empty: boolean;
}

export function daySheetVisibility(s: DaySummary): DaySheetVisibility {
  const vis = {
    agenda: s.events.length > 0 || s.tasks.length > 0,
    bills: s.bills.length > 0,
    transactions: s.transactions.length > 0,
    study: s.studyItems.length > 0,
    deadlines: s.goalDeadlines.length > 0 || s.projectDeadlines.length > 0,
    focus: s.focusMinutes > 0,
    habits: s.habits.some((h) => h.done),
    water: s.water.enabled && s.water.cups > 0,
    mood: !!s.checkin?.mood || !!s.checkin?.diary?.trim(),
  };
  return { ...vis, empty: !Object.values(vis).some(Boolean) };
}

const KIND_ORDER: VisibleCalendarKind[] = [
  "evento", "tarefa", "conta", "estudo", "meta", "projeto",
];
export function monthCellKinds(
  entries: VisibleCalendarEntry[],
  max = 4,
): VisibleCalendarKind[] {
  const present = new Set(entries.map((e) => e.kind));
  return KIND_ORDER.filter((k) => present.has(k)).slice(0, max);
}

// formas + quantos ficaram além do teto, senão tipo cortado sumia sem aviso
export function monthCellMarkers(
  entries: VisibleCalendarEntry[],
  max = 4,
): { kinds: VisibleCalendarKind[]; overflow: number } {
  const kinds = monthCellKinds(entries, max);
  return { kinds, overflow: Math.max(0, entries.length - kinds.length) };
}

export function agendaDaysToShow(
  days: string[],
  daysWithEntries: ReadonlySet<string>,
  today: string,
): string[] {
  return days.filter((d) => d === today || daysWithEntries.has(d));
}
