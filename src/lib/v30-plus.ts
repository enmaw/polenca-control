// conta paga não subtrai de novo. conversão de nota é idempotente
// por igualdade: renomear e converter de novo pode duplicar
import {
  addDays, addMonths, daysInMonth, monthDiff, monthOf, parseMoneyToCents, todayStr,
} from "./dates";
import { defaultCategoryForKind, isExpenseCategory } from "./finance-categories";
import {
  buildTaskFromNote, findTaskFromNote, normTag, noteTaskTag, noteTitle,
} from "./notes-v20";
import { inferCategory, parseCapture } from "./parser";
import type { Reminder } from "./reminders";
import { billsForMonth, dataLocal, habitDoneOn, monthIncomeCents, monthSpentCents } from "./stats";
import type {
  AppData, EventItem, Goal, Habit, Note, Task, Transaction,
} from "./types";

export interface ForecastLine {
  billId: string;
  name: string;
  direction: "gasto" | "entrada";
  amountCents: number;
  dueDate: string;
  month: string;
  overdue: boolean;
  snoozedUntil: string | null;
}

export interface BalanceForecast {
  month: string;
  monthEnd: string;
  currentCents: number;
  incomeCents: number;
  spentCents: number;
  incomePendingCents: number;
  billsPendingCents: number;
  overdueIncomeCents: number;
  overdueBillsCents: number;
  projectedCents: number;
  budgetCents: number;
  remainingBudgetCents: number | null;
  daysRemaining: number;
  dailyAllowanceCents: number | null;
  items: ForecastLine[];
}

export function forecastBalance(data: AppData, today: string): BalanceForecast {
  const month = monthOf(today);
  const dim = daysInMonth(month);
  const monthEnd = `${month}-${String(dim).padStart(2, "0")}`;
  const incomeCents = monthIncomeCents(data, month);
  const spentCents = monthSpentCents(data, month);
  const currentCents = incomeCents - spentCents;

  const billById = new Map(data.bills.map((b) => [b.id, b]));
  const snoozed = data.settings.recurringSnoozed ?? {};
  const items: ForecastLine[] = [];
  for (const m of [addMonths(month, -2), addMonths(month, -1), month]) {
    for (const occ of billsForMonth(data, m)) {
      if (occ.paid || occ.dueDate > monthEnd) continue;
      const bill = billById.get(occ.billId);
      if (!bill) continue;
      // startMonth manda sempre; sem ele, mês anterior à criação não existia
      const earliest =
        bill.startMonth ?? (m < month ? monthOf(dataLocal(bill.createdAt)) : null);
      if (earliest && m < earliest) continue;
      items.push({
        billId: occ.billId,
        name: occ.name,
        direction: occ.direction,
        amountCents: occ.amountCents,
        dueDate: occ.dueDate,
        month: m,
        overdue: occ.dueDate < today,
        snoozedUntil: snoozed[`${occ.billId}:${m}`] ?? null,
      });
    }
  }
  items.sort(
    (a, b) => a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name),
  );

  const sum = (dir: "gasto" | "entrada", overdueOnly = false) =>
    items
      .filter((i) => i.direction === dir && (!overdueOnly || i.overdue))
      .reduce((a, i) => a + i.amountCents, 0);
  const incomePendingCents = sum("entrada");
  const billsPendingCents = sum("gasto");
  const projectedCents = currentCents + incomePendingCents - billsPendingCents;

  const budgetCents = data.settings.monthlyBudgetCents;
  const remainingBudgetCents =
    budgetCents > 0 ? budgetCents - spentCents - billsPendingCents : null;
  const daysRemaining = Math.max(1, dim - Number(today.slice(8)) + 1);
  const basis =
    remainingBudgetCents ??
    (incomeCents + incomePendingCents > 0 ? projectedCents : null);
  const dailyAllowanceCents =
    basis == null
      ? null
      : basis > 0
        ? Math.floor(basis / daysRemaining)
        : Math.trunc(basis / daysRemaining);

  return {
    month,
    monthEnd,
    currentCents,
    incomeCents,
    spentCents,
    incomePendingCents,
    billsPendingCents,
    overdueIncomeCents: sum("entrada", true),
    overdueBillsCents: sum("gasto", true),
    projectedCents,
    budgetCents,
    remainingBudgetCents,
    daysRemaining,
    dailyAllowanceCents,
    items,
  };
}

export interface HabitAdaptation {
  habitId: string;
  habitName: string;
  currentTargetPerWeek: number;
  suggestedTargetPerWeek: number;
  missedDays: number;
  doneInWindow: number;
  windowDays: number;
  message: string;
}

/** só dias completos contam; hábito novo tem carência */
export function habitAdaptation(
  data: AppData,
  habit: Habit,
  today: string,
): HabitAdaptation | null {
  if ((habit.kind ?? "positivo") === "negativo") return null;
  const target = Math.min(7, Math.max(1, Math.round(habit.targetPerWeek ?? 7)));
  if (target <= 1) return null;
  if (habitDoneOn(data, habit.id, today)) return null;

  const createdDate = dataLocal(habit.createdAt);
  const windowDays = target >= 7 ? 3 : target === 2 ? 14 : 7;
  const windowStart = addDays(today, -windowDays);
  const windowEnd = addDays(today, -1);
  if (createdDate > windowStart) return null;

  const doneDays = new Set(
    data.habitLogs
      .filter((l) => l.habitId === habit.id && l.date >= windowStart && l.date <= windowEnd)
      .map((l) => l.date),
  );
  const doneInWindow = doneDays.size;

  let missedDays: number;
  let suggested: number;
  if (target >= 7) {
    if (doneInWindow > 0) return null;
    missedDays = 3;
    suggested = 5;
  } else if (target === 2) {
    if (doneInWindow > 0) return null;
    missedDays = 4;
    suggested = 1;
  } else {
    missedDays = target - doneInWindow;
    if (missedDays < 3) return null;
    suggested = Math.min(target - 1, Math.max(1, doneInWindow + 1));
  }

  const message =
    target >= 7
      ? `Você não marcou "${habit.name}" nos últimos 3 dias. Que tal baixar a meta para ${suggested}x por semana por enquanto?`
      : `Você fez "${habit.name}" ${doneInWindow}x nos últimos ${windowDays} dias, abaixo da meta de ${target}x por semana. Que tal baixar para ${suggested}x por enquanto?`;

  return {
    habitId: habit.id,
    habitName: habit.name,
    currentTargetPerWeek: target,
    suggestedTargetPerWeek: suggested,
    missedDays,
    doneInWindow,
    windowDays,
    message,
  };
}

export interface HabitAdaptationApplied {
  habitId: string;
  previousTargetPerWeek: number;
  targetPerWeek: number;
}

export function applyHabitAdaptation(
  data: AppData,
  habitId: string,
  suggestedTargetPerWeek: number,
): HabitAdaptationApplied | null {
  const habit = data.habits.find((h) => h.id === habitId);
  if (!habit || (habit.kind ?? "positivo") === "negativo") return null;
  const previousTargetPerWeek = habit.targetPerWeek ?? 7;
  const targetPerWeek = Math.min(7, Math.max(1, Math.round(suggestedTargetPerWeek)));
  habit.targetPerWeek = targetPerWeek;
  return { habitId, previousTargetPerWeek, targetPerWeek };
}

export type NoteConversionKind = "tarefa" | "evento" | "gasto" | "meta";

interface NoteConversionBase {
  noteId: string;
  title: string;
  tags: string[];
  marker: string;
}

export type NoteConversion =
  | (NoteConversionBase & {
      kind: "tarefa";
      dueDate: string | null;
      dueTime: string | null;
      notes: string;
      projectId: string | null;
    })
  | (NoteConversionBase & {
      kind: "evento";
      date: string;
      time: string | null;
      recurrence: "nenhuma";
    })
  | (NoteConversionBase & {
      kind: "gasto";
      amountCents: number | null;
      category: string;
      date: string;
    })
  | (NoteConversionBase & {
      kind: "meta";
      target: number;
      month: string;
      deadline: string | null;
      projectId: string | null;
    });

interface NoteHints {
  date: string | null;
  time: string | null;
  amountCents: number | null;
  category: string | null;
  financeDescription: string | null;
  cleanTitle: string;
}

/** Valor/data/hora pelo parser de captura, título primeiro.
 *  Sem ciclo de import: parser não importa este arquivo. */
function noteHints(note: Note, today: string): NoteHints {
  const title = noteTitle(note);
  const lines = [note.title ?? "", ...(note.body ?? "").split("\n")]
    .map((l) => l.trim())
    .filter(Boolean);

  let date: string | null = null;
  let time: string | null = null;
  let amountCents: number | null = null;
  let category: string | null = null;
  let financeDescription: string | null = null;

  for (const line of lines) {
    const r = parseCapture(line, today);
    if (r.kind === "tarefa" || r.kind === "evento") {
      date ??= r.date;
      time ??= r.time;
    } else if (r.kind === "gasto" || r.kind === "entrada") {
      date ??= r.date;
      if (amountCents == null) {
        amountCents = r.amountCents;
        category = r.category;
        financeDescription = r.description;
      }
    } else if (r.kind === "conta-fixa" && amountCents == null) {
      amountCents = r.amountCents;
      category = r.category;
      financeDescription = r.name;
    } else if (r.kind === "lancamentos" && amountCents == null && r.items[0]) {
      amountCents = r.items[0].amountCents;
      category = r.items[0].category;
      financeDescription = r.items[0].description;
      date ??= r.items[0].date;
    }
    if (date && time && amountCents != null) break;
  }

  if (amountCents == null) {
    const m = `${note.title ?? ""}\n${note.body ?? ""}`.match(
      /R\$\s*([\d.]+(?:,\d{1,2})?)/i,
    );
    if (m) amountCents = parseMoneyToCents(m[1]);
  }

  const parsedTitle = parseCapture(title, today);
  const cleanTitle =
    parsedTitle.kind === "tarefa" || parsedTitle.kind === "evento"
      ? parsedTitle.title
      : title;

  return { date, time, amountCents, category, financeDescription, cleanTitle };
}

/** Alvo da meta: "meta de 20" > "20 páginas/livros/…" > valor em reais > 1. */
function noteGoalTarget(note: Note, amountCents: number | null): number {
  const text = `${note.title ?? ""}\n${note.body ?? ""}`;
  const explicit = text.match(/\b(?:meta|objetivo|alvo)\s*(?:de|:)?\s*(\d{1,6})\b/i);
  if (explicit) return Math.max(1, Number(explicit[1]));
  const counted = text.match(
    /\b(\d{1,6})\s*(?:páginas|paginas|livros|vezes|dias|km|minutos|horas|treinos|aulas|capítulos|capitulos|questões|questoes)\b/i,
  );
  if (counted) return Math.max(1, Number(counted[1]));
  if (amountCents != null && amountCents > 0) {
    return Math.max(1, Math.round(amountCents / 100));
  }
  return 1;
}

export function noteConversion(
  note: Note,
  kind: NoteConversionKind,
  opts: { today?: string } = {},
): NoteConversion {
  const today = opts.today ?? todayStr();
  const hints = noteHints(note, today);
  const marker = noteTaskTag(note.id);
  const tags = [
    ...new Set([...(note.tags ?? []).map(normTag).filter(Boolean), marker]),
  ];
  const base: NoteConversionBase = {
    noteId: note.id,
    title: hints.cleanTitle,
    tags,
    marker,
  };

  switch (kind) {
    case "tarefa":
      return {
        ...base,
        kind,
        dueDate: hints.date,
        dueTime: hints.time,
        notes: note.body ?? "",
        projectId: note.projectId ?? null,
      };
    case "evento":
      return {
        ...base,
        kind,
        date: hints.date ?? today,
        time: hints.time,
        recurrence: "nenhuma",
      };
    case "gasto": {
      const category =
        hints.category && isExpenseCategory(hints.category)
          ? hints.category
          : (() => {
              const inferred = inferCategory(hints.financeDescription ?? base.title);
              return isExpenseCategory(inferred)
                ? inferred
                : defaultCategoryForKind("gasto");
            })();
      return {
        ...base,
        kind,
        title: hints.financeDescription ?? base.title,
        amountCents: hints.amountCents,
        category,
        date: hints.date && hints.date <= today ? hints.date : today,
      };
    }
    case "meta":
      return {
        ...base,
        kind,
        title: base.title.replace(/^(?:meta|objetivo|alvo)\s*:\s*/i, ""),
        target: noteGoalTarget(note, hints.amountCents),
        month: hints.date ? monthOf(hints.date) : monthOf(today),
        deadline: hints.date,
        projectId: note.projectId ?? null,
      };
  }
}

export type NoteConversionResult =
  | { kind: "tarefa"; created: boolean; item: Task }
  | { kind: "evento"; created: boolean; item: EventItem }
  | { kind: "gasto"; created: boolean; item: Transaction }
  | { kind: "meta"; created: boolean; item: Goal };

export function applyNoteConversion(
  data: AppData,
  noteId: string,
  kind: NoteConversionKind,
  opts: { id: string; createdAt: string; today?: string },
): NoteConversionResult | null {
  const note = data.notes.find((n) => n.id === noteId);
  if (!note) return null;
  const today = opts.today ?? dataLocal(opts.createdAt);
  const payload = noteConversion(note, kind, { today });

  switch (payload.kind) {
    case "tarefa": {
      const existing = findTaskFromNote(data.tasks, note);
      if (existing) return { kind: payload.kind, created: false, item: existing };
      const task = buildTaskFromNote(note, opts.id, opts.createdAt);
      task.title = payload.title;
      task.dueDate = payload.dueDate;
      task.dueTime = payload.dueTime;
      task.tags = payload.tags;
      data.tasks.push(task);
      return { kind: payload.kind, created: true, item: task };
    }
    case "evento": {
      const existing = data.events.find(
        (e) =>
          e.title === payload.title && e.date === payload.date && e.time === payload.time,
      );
      if (existing) return { kind: payload.kind, created: false, item: existing };
      const item: EventItem = {
        id: opts.id,
        title: payload.title,
        date: payload.date,
        time: payload.time,
        createdAt: opts.createdAt,
        recurrence: payload.recurrence,
      };
      data.events.push(item);
      return { kind: payload.kind, created: true, item };
    }
    case "gasto": {
      if (payload.amountCents == null || payload.amountCents <= 0) return null;
      const existing = data.transactions.find(
        (t) =>
          t.kind === "gasto" &&
          t.description === payload.title &&
          t.amountCents === payload.amountCents &&
          t.date === payload.date &&
          t.category === payload.category,
      );
      if (existing) return { kind: payload.kind, created: false, item: existing };
      const item: Transaction = {
        id: opts.id,
        kind: "gasto",
        description: payload.title,
        category: payload.category,
        amountCents: payload.amountCents,
        date: payload.date,
        createdAt: opts.createdAt,
      };
      data.transactions.push(item);
      return { kind: payload.kind, created: true, item };
    }
    case "meta": {
      const existing = data.goals.find(
        (g) =>
          g.source === "manual" &&
          g.title === payload.title &&
          g.month === payload.month &&
          g.target === payload.target,
      );
      if (existing) return { kind: payload.kind, created: false, item: existing };
      const item: Goal = {
        id: opts.id,
        title: payload.title,
        source: "manual",
        habitId: null,
        target: payload.target,
        current: 0,
        month: payload.month,
        createdAt: opts.createdAt,
        deadline: payload.deadline,
        archivedAt: null,
        pillar: null,
        projectId: payload.projectId,
      };
      data.goals.push(item);
      return { kind: payload.kind, created: true, item };
    }
  }
}

export interface SmartSilence {
  busy: boolean;
  reason: string;
  habitReminderAtHour: 10 | 18 | 20;
  shouldRemindHabitsNow: boolean;
  loadScore: number;
  counts: {
    eventsToday: number;
    studyPlannedToday: number;
    timedTasksToday: number;
    commitments: number;
    tasksToday: number;
    overdueTasks: number;
  };
}

function eventOccursOn(event: EventItem, today: string): boolean {
  if (event.date > today) return false;
  const recurrence = event.recurrence ?? "nenhuma";
  if (recurrence === "nenhuma") return event.date === today;
  if (recurrence === "semanal") {
    const diff = Math.round(
      (new Date(`${today}T12:00:00`).getTime() -
        new Date(`${event.date}T12:00:00`).getTime()) /
        86400000,
    );
    return diff % 7 === 0;
  }
  // mensal: mesmo dia do mês, limitado ao último dia (31 → 28 em fev.)
  if (monthDiff(monthOf(event.date), monthOf(today)) < 0) return false;
  const anchorDay = Number(event.date.slice(8));
  const occurrenceDay = Math.min(anchorDay, daysInMonth(monthOf(today)));
  return Number(today.slice(8)) === occurrenceDay;
}

export function smartSilence(data: AppData, today: string, hour: number): SmartSilence {
  const eventsToday = data.events.filter((e) => eventOccursOn(e, today)).length;
  const studyPlannedToday = (data.studyItems ?? []).filter(
    (i) => !i.done && i.date === today,
  ).length;
  const openTasks = data.tasks.filter((t) => !t.done && !t.snoozed);
  const tasksToday = openTasks.filter((t) => t.dueDate === today).length;
  const timedTasksToday = openTasks.filter(
    (t) => t.dueDate === today && t.dueTime,
  ).length;
  const overdueTasks = openTasks.filter((t) => t.dueDate && t.dueDate < today).length;
  const commitments = eventsToday + studyPlannedToday + timedTasksToday;

  const busy = commitments >= 3 || tasksToday >= 5;
  const free = commitments <= 1 && tasksToday <= 1 && overdueTasks === 0;
  const habitReminderAtHour: 10 | 18 | 20 = busy ? 20 : free ? 10 : 18;
  const reason = busy
    ? commitments >= 3
      ? `dia cheio: ${commitments} compromissos hoje — lembrete de hábito só depois das 20h`
      : `dia cheio: ${tasksToday} tarefas para hoje — lembrete de hábito só depois das 20h`
    : free
      ? "dia livre — pode lembrar dos hábitos a partir das 10h"
      : "dia normal — lembrete de hábito a partir das 18h";

  return {
    busy,
    reason,
    habitReminderAtHour,
    shouldRemindHabitsNow: hour >= habitReminderAtHour,
    loadScore: commitments * 2 + tasksToday + overdueTasks,
    counts: {
      eventsToday,
      studyPlannedToday,
      timedTasksToday,
      commitments,
      tasksToday,
      overdueTasks,
    },
  };
}

export function filterRemindersSmart(
  reminders: Reminder[],
  data: AppData,
  today: string,
  hour: number,
): Reminder[] {
  if (smartSilence(data, today, hour).shouldRemindHabitsNow) return [...reminders];
  return reminders.filter((r) => r.kind !== "sequencia");
}
