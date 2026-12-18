import { addDays, weekdayShort } from "./dates";
import { habitSatisfiedToday } from "./stats";
import { visibleHabits } from "./habits-v20";
import { calendarEntries, type CalendarEntry } from "./v4";
import type { AppData } from "./types";

export interface HomeSummary {
  weekdayShort: string;
  eventsToday: number;
  tasksToday: number;
  tasksOverdue: number;
  habitsTotal: number;
  habitsDone: number;
  habitsPending: number;
  nextEvent: CalendarEntry | null;
  load: "livre" | "leve" | "cheio" | "bem cheio";
  sentence: string;
  loadSentence: string;
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function joinNatural(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} e ${parts[parts.length - 1]}`;
}

export function homeSummary(
  data: AppData,
  today: string,
  nowTime?: string,
): HomeSummary {
  const tomorrow = addDays(today, 1);
  const events = (data.settings.modules.calendario ? calendarEntries(data, today, tomorrow) : [])
    .filter((e) => e.kind === "evento")
    .sort((a, b) => `${a.date}${a.time ?? "99:99"}`.localeCompare(`${b.date}${b.time ?? "99:99"}`));
  const eventsToday = events.filter((e) => e.date === today).length;
  const nextEvent =
    events.find((e) => e.date === today && (!nowTime || !e.time || e.time >= nowTime)) ??
    events.find((e) => e.date === tomorrow) ??
    null;

  const open = data.tasks.filter((t) => !t.done && !t.snoozed);
  const tasksOverdue = open.filter((t) => t.dueDate && t.dueDate < today).length;
  // fixada é pra hoje sem data; atrasada fixada conta uma vez
  const tasksToday = open.filter(
    (t) => t.dueDate === today || (t.pinned && !(t.dueDate && t.dueDate < today)),
  ).length;

  const habits = visibleHabits(data);
  const habitsTotal = habits.length;
  const habitsDone = habits.filter((h) => habitSatisfiedToday(data, h, today)).length;
  const habitsPending = habitsTotal - habitsDone;

  const loadScore = eventsToday + tasksToday + tasksOverdue + habitsPending;
  const load: HomeSummary["load"] =
    loadScore === 0 ? "livre" : loadScore <= 3 ? "leve" : loadScore <= 6 ? "cheio" : "bem cheio";

  const counts: [number, string, string, string][] = [
    [eventsToday, "compromisso", "compromissos", "nenhum compromisso"],
    [tasksToday, "tarefa", "tarefas", "nenhuma tarefa"],
    [habitsTotal, "hábito", "hábitos", "nenhum hábito"],
  ];
  const positives = counts.filter(([n]) => n > 0).map(([n, one, many]) => plural(n, one, many));
  const zeros = counts.filter(([n]) => n === 0).map(([, , , none]) => none);
  let sentence =
    positives.length === 0
      ? `Você não tem ${joinNatural(zeros)} hoje.`
      : zeros.length === 0
        ? `Você tem ${joinNatural(positives)} hoje.`
        : `Você tem ${joinNatural(positives)} hoje, sem ${joinNatural(zeros)}.`;
  if (tasksOverdue > 0) {
    sentence += ` E ${plural(tasksOverdue, "tarefa atrasada", "tarefas atrasadas")}.`;
  }

  const loadSentence =
    load === "livre"
      ? "Dia livre hoje."
      : load === "leve"
        ? "Dia leve hoje."
        : load === "cheio"
          ? "Dia cheio hoje."
          : "Dia bem cheio hoje.";

  return {
    weekdayShort: weekdayShort(today),
    eventsToday,
    tasksToday,
    tasksOverdue,
    habitsTotal,
    habitsDone,
    habitsPending,
    nextEvent,
    load,
    sentence,
    loadSentence,
  };
}
