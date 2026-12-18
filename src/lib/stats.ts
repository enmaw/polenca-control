import { addDays, addMonths, brl, daysInMonth, monthDiff, monthOf, toDateStr, todayStr, weekStart } from "./dates";
import type { AppData, Goal, Habit } from "./types";
import { waterCounterEnabled } from "./v20";
import { visibleHabits } from "./habits-v20";
import { countsAsExpense } from "./fatura-cartao";

// timestamp UTC (createdAt/completedAt) vira o dia daqui, não o dia UTC:
// 02:30Z ainda é a noite anterior no Brasil. Data pura passa direto.
export function dataLocal(timestamp: string): string {
  if (!timestamp || !timestamp.includes("T")) return timestamp.slice(0, 10);
  const d = new Date(timestamp);
  return Number.isNaN(d.getTime()) ? timestamp.slice(0, 10) : toDateStr(d);
}

export function habitDoneOn(data: AppData, habitId: string, date: string): boolean {
  return data.habitLogs.some((l) => l.habitId === habitId && l.date === date);
}

export function habitStreak(data: AppData, habitId: string, today: string): number {
  let streak = 0;
  let cursor = habitDoneOn(data, habitId, today) ? today : addDays(today, -1);
  while (habitDoneOn(data, habitId, cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function waterOn(data: AppData, date: string): number {
  return data.water.find((w) => w.date === date)?.cups ?? 0;
}

export function checkinOn(data: AppData, date: string) {
  return data.checkins.find((c) => c.date === date) ?? null;
}

export interface ScorePart {
  label: string;
  weight: number;
  ratio: number;
  detail: string;
  points: number;
}

export interface DayScore {
  score: number;
  parts: ScorePart[];
  habitsDone: number;
  habitsTotal: number;
  tasksDone: number;
  tasksTotal: number;
  water: number;
  waterGoal: number;
  mood: number | null;
  sleepHours: number | null;
}

export function dayScore(data: AppData, today: string): DayScore {
  const habits = visibleHabits(data);
  const habitsTotal = habits.length;
  const habitsDone = habits.filter((h) => habitSatisfiedToday(data, h, today)).length;
  const todayTasks = data.tasks.filter(
    (t) =>
      t.list === "geral" &&
      ((t.dueDate != null && t.dueDate <= today) || t.pinned) &&
      (t.done
        ? t.dueDate === today ||
          (t.completedAt != null && dataLocal(t.completedAt) === today)
        : !t.snoozed),
  );
  const tasksTotal = todayTasks.length;
  const tasksDone = todayTasks.filter((t) => t.done).length;
  const water = waterOn(data, today);
  const waterGoal = Math.min(20, Math.max(1, Math.round(data.settings.waterGoal) || 8));
  const checkin = checkinOn(data, today);

  const raw: Omit<ScorePart, "points">[] = [];
  if (habitsTotal > 0)
    raw.push({ label: "Hábitos", weight: 40, ratio: habitsDone / habitsTotal, detail: `${habitsDone}/${habitsTotal} hoje` });
  if (tasksTotal > 0)
    raw.push({ label: "Tarefas", weight: 30, ratio: tasksDone / tasksTotal, detail: `${tasksDone}/${tasksTotal} de hoje/foco` });
  if (waterCounterEnabled(data.settings, data.water, data.habits))
    raw.push({
      label: "Água",
      weight: 15,
      ratio: Math.min(1, water / Math.max(1, waterGoal)),
      detail: `${water}/${waterGoal} copos`,
    });
  if (data.settings.modules.humor && checkin?.mood != null)
    raw.push({ label: "Humor", weight: 15, ratio: checkin.mood / 5, detail: `${checkin.mood}/5` });

  const totalWeight = raw.reduce((a, p) => a + p.weight, 0);
  const score =
    totalWeight === 0
      ? 0
      : Math.round((raw.reduce((a, p) => a + p.weight * p.ratio, 0) / totalWeight) * 100);
  const parts: ScorePart[] = raw.map((p) => ({
    ...p,
    points: totalWeight ? Math.round(((p.weight * p.ratio) / totalWeight) * 100) : 0,
  }));

  return {
    score,
    parts,
    habitsDone,
    habitsTotal,
    tasksDone,
    tasksTotal,
    water,
    waterGoal,
    mood: data.settings.modules.humor ? checkin?.mood ?? null : null,
    sleepHours: data.settings.modules.humor ? checkin?.sleepHours ?? null : null,
  };
}

export function monthTransactions(data: AppData, month: string) {
  return data.transactions.filter((t) => monthOf(t.date) === month);
}

export function monthSpentCents(data: AppData, month: string): number {
  return monthTransactions(data, month)
    .filter(countsAsExpense)
    .reduce((a, t) => a + t.amountCents, 0);
}

export function monthIncomeCents(data: AppData, month: string): number {
  return monthTransactions(data, month)
    .filter((t) => t.kind === "entrada")
    .reduce((a, t) => a + t.amountCents, 0);
}

export function spendingByCategory(data: AppData, month: string): { category: string; cents: number }[] {
  const map = new Map<string, number>();
  for (const t of monthTransactions(data, month)) {
    if (!countsAsExpense(t)) continue;
    map.set(t.category, (map.get(t.category) ?? 0) + t.amountCents);
  }
  return [...map.entries()]
    .map(([category, cents]) => ({ category, cents }))
    .sort((a, b) => b.cents - a.cents);
}

export function groupSpendingByCategory(
  parts: { category: string; cents: number }[],
  limit = 5,
): { category: string; cents: number }[] {
  if (limit <= 0 || parts.length <= limit) return parts;
  const top = parts.slice(0, limit).map((p) => ({ ...p }));
  const rest = parts.slice(limit).reduce((a, p) => a + p.cents, 0);
  const outros = top.find((p) => p.category === "Outros");
  if (outros) outros.cents += rest;
  else top.push({ category: "Outros", cents: rest });
  return top;
}

export interface UpcomingBill {
  billId: string;
  name: string;
  amountCents: number;
  dueDate: string;
  paid: boolean;
  kind: "fixa" | "assinatura" | "parcela";
  direction: "gasto" | "entrada";
  installment: number | null;
  installmentsTotal: number | null;
  cardId: string | null;
}

export function billActiveInMonth(
  b: AppData["bills"][number],
  month: string,
): { active: boolean; installment: number | null } {
  if (!b.active) return { active: false, installment: null };
  const start = b.startMonth ?? monthOf(dataLocal(b.createdAt));
  if (month < start) return { active: false, installment: null };
  if (b.kind === "parcela" && b.installmentsTotal) {
    const idx = monthDiff(start, month) + 1;
    if (idx < 1 || idx > b.installmentsTotal) return { active: false, installment: null };
    return { active: true, installment: idx };
  }
  return { active: true, installment: null };
}

export function billsForMonth(data: AppData, month: string): UpcomingBill[] {
  const dim = daysInMonth(month);
  return data.bills
    .map((b) => ({ b, ...billActiveInMonth(b, month) }))
    .filter((x) => x.active)
    .map(({ b, installment }) => {
      const day = Math.min(b.dueDay, dim);
      const dueDate = `${month}-${String(day).padStart(2, "0")}`;
      const paid = data.billPayments.some((p) => p.billId === b.id && p.month === month);
      return {
        billId: b.id,
        name: b.name,
        amountCents: b.amountCents,
        dueDate,
        paid,
        kind: b.kind ?? "fixa",
        direction: b.direction ?? "gasto",
        installment,
        installmentsTotal: b.installmentsTotal ?? null,
        cardId: b.cardId ?? null,
      };
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export function focusMinutesOn(data: AppData, date: string): number {
  return data.focusLogs
    .filter((f) => f.date === date)
    .reduce((a, f) => a + f.minutes, 0);
}

export interface MonthSummary {
  month: string;
  habitsPct: number | null;
  tasksDone: number;
  avgMood: number | null;
  avgSleep: number | null;
  incomeCents: number;
  spentCents: number;
  budgetCents: number;
  goalsDone: number;
  goalsTotal: number;
  bestStreak: { habitName: string; days: number } | null;
  focusMinutes: number;
  readingPage: number | null;
  hasData: boolean;
}

export function monthSummary(data: AppData, month: string, today: string): MonthSummary {
  const dim = daysInMonth(month);
  const elapsed = month === monthOf(today) ? Number(today.slice(8)) : dim;
  const inMonth = (date: string) => monthOf(date) === month;

  const positiveHabits = data.habits.filter((h) => (h.kind ?? "positivo") === "positivo");
  const habitsDone = data.habitLogs.filter(
    (l) => inMonth(l.date) && positiveHabits.some((h) => h.id === l.habitId),
  ).length;
  // hábito criado no meio do mês só entra no denominador da criação pra
  // frente — antes disso ele não existia pra ser cobrado no wrapped
  const habitsPossible = positiveHabits.reduce((a, h) => {
    const created = dataLocal(h.createdAt);
    const activeDays = !created || created < `${month}-01`
      ? elapsed
      : monthOf(created) === month
        ? Math.max(0, elapsed - Number(created.slice(8)) + 1)
        : 0;
    return a + ((h.targetPerWeek ?? 7) / 7) * activeDays;
  }, 0);
  const checkins = data.checkins.filter((c) => inMonth(c.date));
  const moods = checkins.filter((c) => c.mood != null);
  const sleeps = checkins.filter((c) => c.sleepHours != null);
  const avg = (xs: number[]) =>
    xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null;

  const goals = data.goals.filter((g) => g.month === month);
  const goalsDone = goals.filter(
    (g) => g.archivedAt || (g.target > 0 && goalProgress(data, g) >= g.target),
  ).length;

  let bestStreak: MonthSummary["bestStreak"] = null;
  for (const h of data.habits) {
    const days = new Set(
      data.habitLogs.filter((l) => l.habitId === h.id && inMonth(l.date)).map((l) => l.date),
    );
    let run = 0;
    let best = 0;
    for (let d = 1; d <= dim; d++) {
      const date = `${month}-${String(d).padStart(2, "0")}`;
      run = days.has(date) ? run + 1 : 0;
      best = Math.max(best, run);
    }
    if (best >= 2 && (!bestStreak || best > bestStreak.days)) {
      bestStreak = { habitName: h.name, days: best };
    }
  }

  const incomeCents = monthIncomeCents(data, month);
  const spentCents = monthSpentCents(data, month);
  const focusMinutes = data.focusLogs
    .filter((f) => inMonth(f.date))
    .reduce((a, f) => a + f.minutes, 0);
  const tasksDone = data.tasks.filter(
    (t) => t.done && t.completedAt && inMonth(dataLocal(t.completedAt)),
  ).length;

  return {
    month,
    habitsPct: habitsPossible ? Math.min(100, Math.round((habitsDone / habitsPossible) * 100)) : null,
    tasksDone,
    avgMood: data.settings.modules.humor ? avg(moods.map((c) => c.mood ?? 0)) : null,
    avgSleep: data.settings.modules.humor ? avg(sleeps.map((c) => c.sleepHours ?? 0)) : null,
    incomeCents,
    spentCents,
    budgetCents: data.settings.monthlyBudgetCents,
    goalsDone,
    goalsTotal: goals.length,
    bestStreak,
    focusMinutes,
    readingPage: data.reading ? data.reading.currentPage : null,
    hasData:
      habitsDone > 0 || (data.settings.modules.humor && checkins.length > 0) || incomeCents > 0 || spentCents > 0 ||
      tasksDone > 0 || focusMinutes > 0 || goals.length > 0,
  };
}

export { addMonths };

export function goalProgress(data: AppData, goal: Goal, today: string = todayStr()): number {
  const month = goal.month;
  switch (goal.source) {
    case "manual":
      return goal.current;
    case "habito": {
      const habit = data.habits.find((h) => h.id === goal.habitId);
      if (habit && (habit.kind ?? "positivo") === "negativo") {
        // dia limpo só conta depois de vivido: no mês corrente para em
        // hoje, mês futuro ainda é zero
        if (today < `${month}-01`) return 0;
        const monthEnd = `${month}-${String(daysInMonth(month)).padStart(2, "0")}`;
        return daysClean(data, habit, today < monthEnd ? today : monthEnd);
      }
      return data.habitLogs.filter(
        (l) => l.habitId === goal.habitId && monthOf(l.date) === month,
      ).length;
    }
    case "tarefas":
      return data.tasks.filter(
        (t) => t.done && t.completedAt && monthOf(dataLocal(t.completedAt)) === month,
      ).length;
    case "economia": {
      const budget = data.settings.monthlyBudgetCents;
      if (!budget) return 0;
      return Math.max(0, Math.round((budget - monthSpentCents(data, month)) / 100));
    }
    case "paginas":
      return data.reading?.currentPage ?? 0;
    case "agua":
      return data.water
        .filter((w) => monthOf(w.date) === month)
        .reduce((a, w) => a + w.cups, 0);
  }
}

export interface WeekSummary {
  days: string[];
  habitsPct: number | null;
  tasksDone: number;
  spentCents: number;
  avgMood: number | null;
  bestDay: string | null;
  bestScore: number;
  insight: string | null;
}

export function weekSummary(data: AppData, dayInWeek: string): WeekSummary {
  const first = weekStart(dayInWeek);
  const days = Array.from({ length: 7 }, (_, i) => addDays(first, i));
  const positive = data.habits.filter((h) => (h.kind ?? "positivo") === "positivo");
  const habitsTotal = positive.reduce((a, h) => a + (h.targetPerWeek ?? 7), 0);
  const habitsDone = new Set(
    data.habitLogs
      .filter((l) => days.includes(l.date) && positive.some((h) => h.id === l.habitId))
      .map((l) => `${l.habitId}|${l.date}`),
  ).size;
  const tasksDone = data.tasks.filter(
    (t) => t.done && t.completedAt && days.includes(dataLocal(t.completedAt)),
  ).length;
  const spentCents = data.transactions
    .filter((t) => countsAsExpense(t) && days.includes(t.date))
    .reduce((a, t) => a + t.amountCents, 0);
  const moods = data.settings.modules.humor
    ? data.checkins.filter((c) => days.includes(c.date) && c.mood != null)
    : [];
  const avgMood = moods.length
    ? Math.round((moods.reduce((a, c) => a + (c.mood ?? 0), 0) / moods.length) * 10) / 10
    : null;

  let bestDay: string | null = null;
  let bestScore = -1;
  for (const d of days) {
    const s = dayScore(data, d).score;
    if (s > bestScore) {
      bestScore = s;
      bestDay = d;
    }
  }

  let insight: string | null = null;
  const withHabit: number[] = [];
  const withoutHabit: number[] = [];
  for (const c of data.settings.modules.humor ? data.checkins : []) {
    if (c.mood == null || data.habits.length === 0) continue;
    const anyHabit = data.habits.some((h) => (h.kind ?? "positivo") === "positivo" && habitDoneOn(data, h.id, c.date));
    (anyHabit ? withHabit : withoutHabit).push(c.mood);
  }
  if (withHabit.length >= 3 && withoutHabit.length >= 3) {
    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const diff = avg(withHabit) - avg(withoutHabit);
    if (Math.abs(diff) >= 0.5) {
      insight =
        diff > 0
          ? `Nos dias em que você marca algum hábito, seu humor médio é ${diff.toFixed(1).replace(".", ",")} ponto maior.`
          : `Curioso: seu humor médio é maior nos dias sem hábitos marcados. Vale observar.`;
    }
  }

  return {
    days,
    habitsPct: habitsTotal ? Math.min(100, Math.round((habitsDone / habitsTotal) * 100)) : null,
    tasksDone,
    spentCents,
    avgMood,
    bestDay: bestScore > 0 ? bestDay : null,
    bestScore: Math.max(0, bestScore),
    insight,
  };
}

export function habitWeekCount(data: AppData, habitId: string, dateInWeek: string): number {
  const start = weekStart(dateInWeek);
  const end = addDays(start, 6);
  return new Set(
    data.habitLogs
      .filter((l) => l.habitId === habitId && l.date >= start && l.date <= end)
      .map((l) => l.date),
  ).size;
}

/** semana atual não batida não quebra a sequência */
export function habitWeeklyStreak(data: AppData, habit: Habit, today: string): number {
  const target = habit.targetPerWeek ?? 7;
  let streak = habitWeekCount(data, habit.id, today) >= target ? 1 : 0;
  let cursor = addDays(weekStart(today), -7);
  // Limite de segurança: 5 anos de semanas.
  for (let i = 0; i < 260; i++) {
    if (habitWeekCount(data, habit.id, cursor) >= target) {
      streak += 1;
      cursor = addDays(cursor, -7);
    } else break;
  }
  return streak;
}

export function habitBestStreak(data: AppData, habitId: string): number {
  const days = [...new Set(data.habitLogs.filter((l) => l.habitId === habitId).map((l) => l.date))].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export function daysClean(data: AppData, habit: Habit, today: string): number {
  const relapses = data.habitLogs
    .filter((l) => l.habitId === habit.id && l.date <= today)
    .map((l) => l.date)
    .sort();
  const last = relapses[relapses.length - 1];
  const from = last ?? dataLocal(habit.createdAt);
  const diff = Math.round(
    (new Date(`${today}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / 86400000,
  );
  return Math.max(0, diff);
}

export function habitSatisfiedToday(data: AppData, habit: Habit, today: string): boolean {
  if ((habit.kind ?? "positivo") === "negativo") return !habitDoneOn(data, habit.id, today);
  if (habitDoneOn(data, habit.id, today)) return true;
  const target = habit.targetPerWeek ?? 7;
  return target < 7 && habitWeekCount(data, habit.id, today) >= target;
}

export function habitMustDoToday(data: AppData, habit: Habit, today: string): boolean {
  if ((habit.kind ?? "positivo") === "negativo" || habitDoneOn(data, habit.id, today)) return false;
  const target = habit.targetPerWeek ?? 7;
  if (target >= 7) return habitStreak(data, habit.id, today) >= 3;
  const done = habitWeekCount(data, habit.id, today);
  if (done >= target) return false;
  const daysLeftInWeek = 7 - ((new Date(`${today}T12:00:00`).getDay() + 6) % 7);
  return target - done >= daysLeftInWeek;
}

export function categoryAlerts(data: AppData, month: string): { category: string; text: string }[] {
  const prev = addMonths(month, -1);
  const current = new Map(spendingByCategory(data, month).map((c) => [c.category, c.cents]));
  const previous = new Map(spendingByCategory(data, prev).map((c) => [c.category, c.cents]));
  const budget = data.settings.monthlyBudgetCents;
  const out: { category: string; text: string }[] = [];
  for (const [category, cents] of current) {
    const before = previous.get(category) ?? 0;
    if (before > 0 && cents >= before * 1.3 && cents - before >= 5000) {
      out.push({
        category,
        text: `${category} já passou do mês passado: ${brl(cents)} contra ${brl(before)}.`,
      });
    } else if (budget > 0 && cents > budget * 0.5) {
      out.push({
        category,
        text: `${category} sozinho é mais da metade do orçamento: ${brl(cents)}.`,
      });
    }
  }
  for (const b of data.categoryBudgets ?? []) {
    const cents = current.get(b.category) ?? 0;
    if (b.limitCents > 0 && cents > b.limitCents && !out.some((x) => x.category === b.category)) {
      out.push({ category: b.category, text: `${b.category} passou do limite da categoria: ${brl(cents)} de ${brl(b.limitCents)}.` });
    } else if (b.limitCents > 0 && cents >= b.limitCents * 0.8 && !out.some((x) => x.category === b.category)) {
      out.push({ category: b.category, text: `${b.category} está perto do limite: ${brl(cents)} de ${brl(b.limitCents)}.` });
    }
  }
  return out.sort((a, b) => a.category.localeCompare(b.category));
}

export interface MonthClosing {
  month: string;
  incomeCents: number;
  spentCents: number;
  leftoverCents: number;
  budgetCents: number;
  unpaidBillsCents: number;
  byCategory: { category: string; cents: number }[];
  prevLeftoverCents: number | null;
  prevSpentCents: number | null;
}

export function monthClosing(data: AppData, month: string): MonthClosing {
  const bills = billsForMonth(data, month);
  const paidOut = bills
    .filter((b) => b.paid && b.direction === "gasto")
    .reduce((a, b) => a + b.amountCents, 0);
  const paidIn = bills
    .filter((b) => b.paid && b.direction === "entrada")
    .reduce((a, b) => a + b.amountCents, 0);
  const income = monthIncomeCents(data, month) + paidIn;
  const spent = monthSpentCents(data, month) + paidOut;
  const prevMonth = addMonths(month, -1);
  const prevHas =
    monthTransactions(data, prevMonth).length > 0 ||
    billsForMonth(data, prevMonth).some((b) => b.paid);
  const prev = prevHas ? monthClosingShallow(data, prevMonth) : null;
  return {
    month,
    incomeCents: income,
    spentCents: spent,
    leftoverCents: income - spent,
    budgetCents: data.settings.monthlyBudgetCents,
    unpaidBillsCents: bills
      .filter((b) => !b.paid && b.direction === "gasto")
      .reduce((a, b) => a + b.amountCents, 0),
    byCategory: spendingByCategory(data, month),
    prevLeftoverCents: prev?.leftover ?? null,
    prevSpentCents: prev?.spent ?? null,
  };
}

function monthClosingShallow(data: AppData, month: string): { leftover: number; spent: number } {
  const bills = billsForMonth(data, month);
  const paidOut = bills.filter((b) => b.paid && b.direction === "gasto").reduce((a, b) => a + b.amountCents, 0);
  const paidIn = bills.filter((b) => b.paid && b.direction === "entrada").reduce((a, b) => a + b.amountCents, 0);
  const income = monthIncomeCents(data, month) + paidIn;
  const spent = monthSpentCents(data, month) + paidOut;
  return { leftover: income - spent, spent };
}

export interface GoalPace {
  remaining: number;
  daysLeft: number;
  perDay: number;
  deadline: string;
  overdue: boolean;
  done: boolean;
}

export function goalPace(goal: Goal, current: number, today: string): GoalPace {
  const deadline =
    goal.deadline ?? `${goal.month}-${String(daysInMonth(goal.month)).padStart(2, "0")}`;
  const remaining = Math.max(0, goal.target - current);
  const diff = Math.round(
    (new Date(`${deadline}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86400000,
  );
  const daysLeft = diff + 1;
  return {
    remaining,
    daysLeft,
    perDay: remaining === 0 ? 0 : Math.ceil((remaining / Math.max(1, daysLeft)) * 10) / 10,
    deadline,
    overdue: diff < 0 && remaining > 0,
    done: remaining === 0,
  };
}

export interface GoalRisk {
  level: "batida" | "vencida" | "impossivel" | "risco" | "ok";
  availableDays: number;
  requiredPerDay: number;
  startsInDays: number;
}

export function goalRisk(
  goal: Goal,
  current: number,
  today: string,
  maxPerDay: number | null = null,
): GoalRisk {
  const pace = goalPace(goal, current, today);
  const monthStart = `${goal.month}-01`;
  const from = today > monthStart ? today : monthStart;
  const span = Math.round(
    (new Date(`${pace.deadline}T12:00:00`).getTime() -
      new Date(`${from}T12:00:00`).getTime()) / 86400000,
  );
  const availableDays = Math.max(0, span + 1);
  const startsInDays = Math.max(
    0,
    Math.round(
      (new Date(`${monthStart}T12:00:00`).getTime() -
        new Date(`${today}T12:00:00`).getTime()) / 86400000,
    ),
  );
  const requiredPerDay =
    pace.remaining === 0
      ? 0
      : availableDays > 0
        ? Math.ceil((pace.remaining / availableDays) * 10) / 10
        : Number.POSITIVE_INFINITY;
  const level: GoalRisk["level"] = pace.done
    ? "batida"
    : pace.overdue
      ? "vencida"
      : availableDays === 0 ||
          (maxPerDay != null && pace.remaining > availableDays * maxPerDay)
        ? "impossivel"
        : maxPerDay != null && requiredPerDay > maxPerDay * 0.8
          ? "risco"
          : "ok";
  return { level, availableDays, requiredPerDay, startsInDays };
}

export function historicalMonthAverage(
  data: AppData,
  beforeMonth: string,
  today: string,
): { months: number; habitsPct: number | null; tasksDone: number | null; avgMood: number | null; avgSleep: number | null; spentCents: number | null } {
  const summaries: MonthSummary[] = [];
  for (let i = 1; i <= 24; i++) {
    const m = addMonths(beforeMonth, -i);
    const s = monthSummary(data, m, today);
    if (s.hasData) summaries.push(s);
  }
  const avg = (xs: (number | null)[]) => {
    const vs = xs.filter((x): x is number => x != null);
    return vs.length ? Math.round((vs.reduce((a, b) => a + b, 0) / vs.length) * 10) / 10 : null;
  };
  return {
    months: summaries.length,
    habitsPct: avg(summaries.map((s) => s.habitsPct)),
    tasksDone: avg(summaries.map((s) => s.tasksDone)),
    avgMood: avg(summaries.map((s) => s.avgMood)),
    avgSleep: avg(summaries.map((s) => s.avgSleep)),
    spentCents: avg(summaries.map((s) => s.spentCents)),
  };
}

export interface CorrelationBucket {
  label: string;
  avgMood: number;
  n: number;
}

export function moodBySleep(data: AppData): CorrelationBucket[] {
  const buckets: { label: string; test: (h: number) => boolean; moods: number[] }[] = [
    { label: "menos de 6h", test: (h) => h < 6, moods: [] },
    { label: "6–7h", test: (h) => h >= 6 && h < 7, moods: [] },
    { label: "7–8h", test: (h) => h >= 7 && h < 8, moods: [] },
    { label: "8h ou mais", test: (h) => h >= 8, moods: [] },
  ];
  for (const c of data.checkins) {
    if (c.mood == null || c.sleepHours == null) continue;
    buckets.find((b) => b.test(c.sleepHours ?? 0))?.moods.push(c.mood);
  }
  return buckets
    .filter((b) => b.moods.length >= 2)
    .map((b) => ({
      label: b.label,
      avgMood: Math.round((b.moods.reduce((a, x) => a + x, 0) / b.moods.length) * 10) / 10,
      n: b.moods.length,
    }));
}

export interface DailySpendAllowance {
  remainingCents: number;
  daysRemaining: number;
  /** arredonda pra baixo: gastar isso todo dia não estoura */
  perDayCents: number;
  budgetCents: number;
  spentCents: number;
  unpaidBillsCents: number;
  incomeCents: number;
  expectedIncomeCents: number;
  hasBudget: boolean;
  hasBasis: boolean;
}

export function dailySpendAllowance(data: AppData, today: string): DailySpendAllowance {
  const month = monthOf(today);
  const budgetCents = data.settings.monthlyBudgetCents;
  const spentCents = monthSpentCents(data, month);
  const incomeCents = monthIncomeCents(data, month);
  const bills = billsForMonth(data, month);
  const unpaidBillsCents = bills
    .filter((b) => b.direction === "gasto" && !b.paid)
    .reduce((a, b) => a + b.amountCents, 0);
  const expectedIncomeCents = bills
    .filter((b) => b.direction === "entrada" && !b.paid)
    .reduce((a, b) => a + b.amountCents, 0);
  const remainingCents =
    (budgetCents > 0 ? budgetCents : incomeCents + expectedIncomeCents) -
    spentCents -
    unpaidBillsCents;
  const daysRemaining = Math.max(1, daysInMonth(month) - Number(today.slice(8)) + 1);
  return {
    remainingCents,
    daysRemaining,
    perDayCents:
      remainingCents > 0
        ? Math.floor(remainingCents / daysRemaining)
        : Math.trunc(remainingCents / daysRemaining),
    budgetCents,
    spentCents,
    unpaidBillsCents,
    incomeCents,
    expectedIncomeCents,
    hasBudget: budgetCents > 0,
    hasBasis: budgetCents > 0 || incomeCents + expectedIncomeCents > 0,
  };
}

export interface MonthDelta {
  diffCents: number;
  ratio: number | null;
  direction: "up" | "down" | "flat";
}

/** sem base anterior, ratio null (nada de % inventado) */
export function monthOverMonthDelta(
  currentCents: number,
  previousCents: number | null,
): MonthDelta {
  if (previousCents == null) {
    return { diffCents: currentCents, ratio: null, direction: currentCents > 0 ? "up" : "flat" };
  }
  const diffCents = currentCents - previousCents;
  const ratio = previousCents > 0 ? diffCents / previousCents : null;
  const direction =
    ratio != null
      ? ratio > 0.005
        ? "up"
        : ratio < -0.005
          ? "down"
          : "flat"
      : diffCents > 0
        ? "up"
        : diffCents < 0
          ? "down"
          : "flat";
  return { diffCents, ratio, direction };
}
