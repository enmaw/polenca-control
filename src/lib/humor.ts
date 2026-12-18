import { addDays, lastNDays, monthOf, weekday } from "./dates";
import { moodBySleep } from "./stats";
import { habitMoodHint } from "./v15c";
import type { AppData } from "./types";

export const MOOD_NAMES = ["péssimo", "ruim", "ok", "bom", "ótimo"];
export const MOOD_BG = [7, 6, 4, 8, 3].map(
  (n) => `color-mix(in srgb, var(--viz-${n}) 48%, var(--card))`,
);

const WEEKDAY_NAMES = [
  "domingos", "segundas", "terças", "quartas", "quintas", "sextas", "sábados",
];

const fmt1 = (n: number) => n.toFixed(1).replace(".", ",");
const avg = (xs: number[]) =>
  xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null;

export interface HumorPatterns {
  weekAvg: number | null;
  weekDays: number;
  monthAvg: number | null;
  monthDays: number;
  sleepWeekAvg: number | null;
  lines: string[];
}

export function humorPatterns(data: AppData, today: string): HumorPatterns {
  const week = new Set(lastNDays(today, 7));
  const month = monthOf(today);
  // nada de futuro nem humor fora de 1–5 na média
  const seen = new Set<string>();
  const checkins = data.checkins.filter((c) => {
    if (c.date > today || seen.has(c.date)) return false;
    seen.add(c.date);
    return true;
  });
  const validMood = (mood: number | null): mood is number =>
    mood != null && Number.isInteger(mood) && mood >= 1 && mood <= 5;
  const moodsIn = (test: (date: string) => boolean) =>
    checkins
      .filter((c) => validMood(c.mood) && test(c.date))
      .map((c) => c.mood!);
  const weekMoods = moodsIn((d) => week.has(d));
  const monthMoods = moodsIn((d) => monthOf(d) === month);
  const sleepWeek = checkins
    .filter(
      (c) =>
        week.has(c.date) &&
        c.sleepHours != null &&
        Number.isFinite(c.sleepHours) &&
        c.sleepHours > 0 &&
        c.sleepHours <= 24,
    )
    .map((c) => c.sleepHours!);

  const lines: string[] = [];

  const byWeekday = new Map<number, number[]>();
  for (const c of checkins) {
    if (!validMood(c.mood)) continue;
    const wd = weekday(c.date);
    byWeekday.set(wd, [...(byWeekday.get(wd) ?? []), c.mood]);
  }
  const ranked = [...byWeekday.entries()]
    .filter(([, xs]) => xs.length >= 2)
    .map(([wd, xs]) => ({ wd, avg: avg(xs)!, n: xs.length }))
    .sort((a, b) => b.avg - a.avg);
  if (ranked.length >= 2 && ranked[0].avg - ranked[ranked.length - 1].avg >= 0.5) {
    lines.push(
      `Suas ${WEEKDAY_NAMES[ranked[0].wd]} costumam ser melhores: humor médio ${fmt1(ranked[0].avg)}/5.`,
    );
  }

  // sono impossível (99h, NaN) sai, senão inventa a comparação
  const clean = {
    ...data,
    checkins: checkins
      .filter((c) => validMood(c.mood))
      .map((c) =>
        c.sleepHours != null &&
        Number.isFinite(c.sleepHours) &&
        c.sleepHours > 0 &&
        c.sleepHours <= 24
          ? c
          : { ...c, sleepHours: null },
      ),
  };
  const sleepBuckets = moodBySleep(clean);
  if (sleepBuckets.length >= 2) {
    const best = [...sleepBuckets].sort((a, b) => b.avgMood - a.avgMood)[0];
    const worst = [...sleepBuckets].sort((a, b) => a.avgMood - b.avgMood)[0];
    if (best.label !== worst.label && best.avgMood - worst.avgMood >= 0.5) {
      lines.push(
        `Dormindo ${best.label}, seu humor médio é ${fmt1(best.avgMood)}/5 — contra ${fmt1(worst.avgMood)}/5 com ${worst.label}.`,
      );
    }
  }

  const hint = habitMoodHint(clean, today);
  if (hint && Math.abs(hint.withAvg - hint.withoutAvg) >= 0.4) {
    lines.push(
      hint.negative
        ? `Nos dias sem “${hint.habitName}”, seu humor médio é ${fmt1(hint.withoutAvg)}/5; nos dias com, ${fmt1(hint.withAvg)}/5.`
        : `Nos dias de “${hint.habitName}”, seu humor médio é ${fmt1(hint.withAvg)}/5; sem, ${fmt1(hint.withoutAvg)}/5.`,
    );
  }

  const recorded = new Set(
    checkins.filter((c) => validMood(c.mood)).map((c) => c.date),
  );
  let streak = 0;
  let cursor = recorded.has(today) ? today : addDays(today, -1);
  while (recorded.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  if (streak >= 3) lines.push(`${streak} dias seguidos registrando como você está.`);

  return {
    weekAvg: avg(weekMoods),
    weekDays: weekMoods.length,
    monthAvg: avg(monthMoods),
    monthDays: monthMoods.length,
    sleepWeekAvg: avg(sleepWeek),
    lines,
  };
}
