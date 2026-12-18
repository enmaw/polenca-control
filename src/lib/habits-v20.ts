import { addDays, weekStart } from "./dates";
import type { AppData, Habit, Settings } from "./types";
import { isWaterCounterName, waterCounterEnabled } from "./v20";

export { isWaterCounterName };

type WaterInput =
  | AppData
  | Settings
  | {
      settings?: Pick<Settings, "waterEnabled"> | null;
      water?: AppData["water"] | null;
      habits?: Pick<Habit, "name" | "kind">[] | null;
    }
  | Pick<Settings, "waterEnabled">
  | null
  | undefined;

export function isWaterEnabled(input: WaterInput, extra?: WaterInput): boolean {
  const pick = (x: WaterInput) => {
    if (!x || typeof x !== "object") return {};
    if ("settings" in x || "water" in x || "habits" in x) {
      const o = x as {
        settings?: Pick<Settings, "waterEnabled"> | null;
        water?: AppData["water"] | null;
        habits?: Pick<Habit, "name" | "kind">[] | null;
      };
      return {
        waterEnabled: o.settings?.waterEnabled,
        water: o.water ?? undefined,
        habits: o.habits ?? undefined,
      };
    }
    return { waterEnabled: (x as Pick<Settings, "waterEnabled">).waterEnabled };
  };
  const a = pick(input);
  const b = pick(extra);
  return waterCounterEnabled(
    { waterEnabled: a.waterEnabled ?? b.waterEnabled },
    a.water ?? b.water ?? [],
    a.habits ?? b.habits ?? [],
  );
}

export function isAvoidHabit(habit: Habit): boolean {
  return (habit.kind ?? "positivo") === "negativo";
}

export function visibleHabits(data: AppData): Habit[] {
  if (!isWaterEnabled(data)) return data.habits;
  return data.habits.filter((h) => isAvoidHabit(h) || !isWaterCounterName(h.name));
}

export function habitLoggedOn(data: AppData, habitId: string, date: string): boolean {
  return data.habitLogs.some((l) => l.habitId === habitId && l.date === date);
}

export function habitDoneToday(data: AppData, habit: Habit, today: string): boolean {
  if (isAvoidHabit(habit)) return false;
  return habitLoggedOn(data, habit.id, today);
}

export function habitRelapsedToday(data: AppData, habit: Habit, today: string): boolean {
  return isAvoidHabit(habit) && habitLoggedOn(data, habit.id, today);
}

export interface HabitWeekProgress {
  count: number;
  target: number;
  remaining: number;
  met: boolean;
}

export function habitWeekProgress(data: AppData, habit: Habit, today: string): HabitWeekProgress {
  const target = Math.min(7, Math.max(1, habit.targetPerWeek ?? 7));
  const start = weekStart(today);
  const end = addDays(start, 6);
  // dias distintos até hoje: log duplicado ou de dia futuro da
  // semana não infla a meta
  const count = new Set(
    data.habitLogs
      .filter((l) => l.habitId === habit.id && l.date >= start && l.date <= end && l.date <= today)
      .map((l) => l.date),
  ).size;
  return { count, target, remaining: Math.max(0, target - count), met: count >= target };
}

export function habitSatisfiedToday(data: AppData, habit: Habit, today: string): boolean {
  if (isAvoidHabit(habit)) return !habitLoggedOn(data, habit.id, today);
  if (habitLoggedOn(data, habit.id, today)) return true;
  const week = habitWeekProgress(data, habit, today);
  return week.target < 7 && week.met;
}

export function habitDueToday(data: AppData, habit: Habit, today: string): boolean {
  if (isAvoidHabit(habit)) return true;
  if (habitLoggedOn(data, habit.id, today)) return false;
  return !habitWeekProgress(data, habit, today).met;
}

export function habitStreakDays(data: AppData, habit: Habit, today: string): number {
  if (isAvoidHabit(habit)) return habitDaysClean(data, habit, today);
  let streak = 0;
  let cursor = habitLoggedOn(data, habit.id, today) ? today : addDays(today, -1);
  while (habitLoggedOn(data, habit.id, cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function habitDaysClean(data: AppData, habit: Habit, today: string): number {
  const relapses = data.habitLogs
    .filter((l) => l.habitId === habit.id && l.date <= today)
    .map((l) => l.date)
    .sort();
  const last = relapses[relapses.length - 1];
  // createdAt é timestamp UTC: o dia é o daqui, não o do slice
  const created = habit.createdAt?.includes("T")
    ? (() => {
        const d = new Date(habit.createdAt);
        return Number.isNaN(d.getTime())
          ? habit.createdAt.slice(0, 10)
          : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      })()
    : habit.createdAt?.slice(0, 10);
  const from = last ?? created ?? today;
  const diff = Math.round(
    (new Date(`${today}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / 86400000,
  );
  return Math.max(0, diff);
}

export interface WaterProgress {
  enabled: boolean;
  cups: number;
  goal: number;
  remaining: number;
  ratio: number;
  done: boolean;
}

export function waterProgress(data: AppData, today: string): WaterProgress {
  const rawCups = data.water.find((w) => w.date === today)?.cups ?? 0;
  const cups = Number.isFinite(rawCups)
    ? Math.min(30, Math.max(0, Math.round(rawCups)))
    : 0;
  const rawGoal = data.settings.waterGoal;
  const goal =
    Number.isFinite(rawGoal) && rawGoal > 0
      ? Math.min(20, Math.max(1, Math.round(rawGoal)))
      : 8;
  return {
    enabled: isWaterEnabled(data),
    cups,
    goal,
    remaining: Math.max(0, goal - cups),
    ratio: Math.min(1, cups / goal),
    done: cups >= goal,
  };
}
