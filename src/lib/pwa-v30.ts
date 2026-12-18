import { monthOf } from "./dates";
import { upcomingAgendaEvents } from "./home-agenda";
import { billsForMonth, habitSatisfiedToday } from "./stats";
import { visibleHabits } from "./habits-v20";
import { countsAsExpense } from "./fatura-cartao";
import type { AppData, Task } from "./types";

export type PwaShortcut = "tarefa" | "gasto" | "humor";

export interface PwaLaunch {
  shortcut: PwaShortcut | null;
  shareText: string | null;
  hasParams: boolean;
}

const SHORTCUTS: PwaShortcut[] = ["tarefa", "gasto", "humor"];

export function shareCaptureText(parts: {
  title?: string | null;
  text?: string | null;
  url?: string | null;
}): string {
  const kept: string[] = [];
  for (const raw of [parts.title, parts.text, parts.url]) {
    const piece = (raw ?? "").trim();
    if (!piece) continue;
    if (kept.some((k) => k === piece || k.includes(piece))) continue;
    kept.push(piece);
  }
  return kept.join(" ").slice(0, 1000).trim();
}

export function parsePwaLaunch(search: string | URLSearchParams): PwaLaunch {
  const params =
    typeof search === "string"
      ? new URLSearchParams(search.startsWith("?") ? search.slice(1) : search)
      : search;
  const hasParams = ["atalho", "title", "text", "url"].some((k) => params.has(k));
  const rawShortcut = params.get("atalho");
  const shortcut = SHORTCUTS.includes(rawShortcut as PwaShortcut)
    ? (rawShortcut as PwaShortcut)
    : null;
  const shareText =
    shareCaptureText({
      title: params.get("title"),
      text: params.get("text"),
      url: params.get("url"),
    }) || null;
  return { shortcut, shareText, hasParams };
}

export function badgeCount(data: AppData, today: string): number {
  const tasks = data.tasks.filter(
    (t) => !t.done && !t.snoozed && t.dueDate && t.dueDate <= today,
  ).length;
  if (!data.settings.modules.financas) return tasks;
  const bills = billsForMonth(data, monthOf(today)).filter(
    (b) => !b.paid && b.direction === "gasto" && b.dueDate <= today,
  ).length;
  return tasks + bills;
}

export interface BadgeNavigator {
  setAppBadge?: (count?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
}

export function applyAppBadge(
  count: number,
  nav: BadgeNavigator | undefined =
    typeof navigator !== "undefined" ? (navigator as BadgeNavigator) : undefined,
): void {
  if (!nav) return;
  try {
    const result =
      count > 0 ? nav.setAppBadge?.(count) : nav.clearAppBadge?.();
    void Promise.resolve(result).catch(() => {});
  } catch {
  }
}

export interface WidgetSummary {
  tasksToday: Task[];
  tasksOverdue: Task[];
  agenda: { title: string; time: string | null }[];
  habitsDone: number;
  habitsTotal: number;
  spentTodayCents: number | null;
  spentMonthCents: number | null;
  mood: number | null;
}

export function widgetSummary(data: AppData, today: string): WidgetSummary {
  const modules = data.settings.modules;
  const open = data.tasks.filter((t) => !t.done && !t.snoozed);
  const habits = visibleHabits(data);
  const byTime = (a: Task, b: Task) =>
    `${a.dueTime ?? "99:99"}${a.title}`.localeCompare(`${b.dueTime ?? "99:99"}${b.title}`);
  const spent = (test: (date: string) => boolean) =>
    data.transactions
      .filter((t) => countsAsExpense(t) && test(t.date))
      .reduce((sum, t) => sum + t.amountCents, 0);
  return {
    tasksToday: open
      .filter((t) => t.dueDate === today || (t.pinned && !(t.dueDate && t.dueDate < today)))
      .sort(byTime),
    tasksOverdue: open
      .filter((t) => t.dueDate && t.dueDate < today)
      .sort((a, b) => `${a.dueDate}${a.dueTime ?? "99:99"}`.localeCompare(`${b.dueDate}${b.dueTime ?? "99:99"}`)),
    agenda: modules.calendario
      ? upcomingAgendaEvents(data, today, 0).map((e) => ({ title: e.title, time: e.time }))
      : [],
    habitsDone: habits.filter((h) => habitSatisfiedToday(data, h, today)).length,
    habitsTotal: habits.length,
    spentTodayCents: modules.financas ? spent((d) => d === today) : null,
    spentMonthCents: modules.financas ? spent((d) => monthOf(d) === monthOf(today)) : null,
    mood: modules.humor
      ? (data.checkins.find((c) => c.date === today)?.mood ?? null)
      : null,
  };
}
