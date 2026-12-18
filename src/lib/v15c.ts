import { todayStr } from "./dates";
import type { AppData, Habit } from "./types";

export function habitStartDate(
  habit: Habit,
  habitLogs: { habitId: string; date: string }[],
  today: string,
): string | null {
  const created = habit.createdAt ? new Date(habit.createdAt) : null;
  if (created && !Number.isNaN(created.getTime())) {
    const start = todayStr(created);
    return start > today ? today : start;
  }
  const firstLog = habitLogs
    .filter((l) => l.habitId === habit.id)
    .map((l) => l.date)
    .sort()[0];
  if (!firstLog) return null;
  return firstLog > today ? today : firstLog;
}

export interface HabitMoodHint {
  habitName: string;
  negative: boolean;
  withAvg: number;
  withN: number;
  withoutAvg: number;
  withoutN: number;
}

export const HABIT_MOOD_MIN_N = 3;

export function habitMoodHint(data: AppData, today: string): HabitMoodHint | null {
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const round1 = (x: number) => Math.round(x * 10) / 10;
  let best: HabitMoodHint | null = null;
  for (const habit of data.habits) {
    const start = habitStartDate(habit, data.habitLogs, today);
    const logDays = new Set(
      data.habitLogs.filter((l) => l.habitId === habit.id).map((l) => l.date),
    );
    const withMood: number[] = [];
    const withoutMood: number[] = [];
    for (const c of data.checkins) {
      if (c.mood == null) continue;
      // antes do início do hábito não conta como "dia sem"
      if (start && c.date < start) continue;
      (logDays.has(c.date) ? withMood : withoutMood).push(c.mood);
    }
    if (withMood.length < HABIT_MOOD_MIN_N || withoutMood.length < HABIT_MOOD_MIN_N) continue;
    const hint: HabitMoodHint = {
      habitName: habit.name,
      negative: (habit.kind ?? "positivo") === "negativo",
      withAvg: round1(avg(withMood)),
      withN: withMood.length,
      withoutAvg: round1(avg(withoutMood)),
      withoutN: withoutMood.length,
    };
    if (
      !best ||
      Math.abs(hint.withAvg - hint.withoutAvg) > Math.abs(best.withAvg - best.withoutAvg) ||
      (Math.abs(hint.withAvg - hint.withoutAvg) === Math.abs(best.withAvg - best.withoutAvg) &&
        hint.withN + hint.withoutN > best.withN + best.withoutN)
    ) {
      best = hint;
    }
  }
  return best;
}

